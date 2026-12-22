import { AppError } from '../../platform/http/shared-error.js';
import { z } from 'zod';
import ipaddr from 'ipaddr.js';
import { createHmac, createHash } from 'node:crypto';
import type { Queryable } from '../../platform/database/database.js';

export const policySchema = z
  .object({
    mode: z.enum(['review', 'monitor']).default('review'),
    hold_score: z.number().int().min(1).max(100).default(50),
    burst_clicks: z.number().int().min(2).max(10000).default(10),
    burst_seconds: z.number().int().min(1).max(3600).default(60),
    min_latency_seconds: z.number().int().min(0).max(86400).default(2),
    max_latency_hours: z
      .number()
      .int()
      .min(1)
      .max(87600)
      .nullable()
      .default(null),
    cvr_min_clicks: z.number().int().min(10).max(1000000).default(20),
    cvr_percent: z.number().min(1).max(100).default(80),
    cvr_window_hours: z.number().int().min(1).max(168).default(24),
    max_conversions_per_click: z
      .number()
      .int()
      .min(1)
      .max(10000)
      .nullable()
      .default(null),
    block_automated_clicks: z.boolean().default(false),
  })
  .strict()
  .refine(
    (p) =>
      p.max_latency_hours === null ||
      p.max_latency_hours * 3600 > p.min_latency_seconds,
    'Maximum latency must exceed minimum latency'
  );
export type Policy = z.infer<typeof policySchema>;
export function object(value: unknown) {
  return typeof value === 'string' ? JSON.parse(value) : (value ?? {});
}
export async function readPolicy(
  db: Queryable,
  org: string,
  assignment?: string
) {
  const row = (
    await db.query(
      'SELECT settings,version FROM fraud_policies WHERE organization_id=$1',
      [org]
    )
  ).rows[0];
  const base = policySchema.parse(object(row?.settings)),
    version = Number(row?.version ?? 0);
  if (!assignment)
    return { settings: base, version, sources: { agency_version: version } };
  const context = (
    await db.query(
      `SELECT o.id AS offer_id,o.fraud_overrides AS offer_overrides,o.fraud_version AS offer_version,p.id AS publisher_id,p.fraud_overrides AS publisher_overrides,p.fraud_version AS publisher_version FROM offer_assignments a JOIN offers o ON o.id=a.offer_id AND o.organization_id=a.organization_id JOIN publishers p ON p.id=a.publisher_id AND p.organization_id=a.organization_id WHERE a.organization_id=$1 AND a.id=$2`,
      [org, assignment]
    )
  ).rows[0];
  if (!context)
    throw new AppError('not_found', 'not_found', 'Assignment not found', 404);
  return {
    settings: policySchema.parse({
      ...base,
      ...object(context.publisher_overrides),
      ...object(context.offer_overrides),
    }),
    version,
    sources: {
      agency_version: version,
      publisher: {
        id: context.publisher_id,
        version: context.publisher_version,
      },
      offer: { id: context.offer_id, version: context.offer_version },
    },
  };
}
export const overridesSchema = z
  .record(z.string(), z.unknown())
  .superRefine((value, ctx) => {
    const fields = policySchema.shape as Record<string, z.ZodType>;
    for (const [key, input] of Object.entries(value)) {
      if (!Object.hasOwn(fields, key) || !fields[key].safeParse(input).success)
        ctx.addIssue({
          code: 'custom',
          path: [key],
          message: 'Invalid policy override',
        });
    }
  });
export async function validatePolicyTree(
  db: Queryable,
  org: string,
  base: Policy,
  change?: {
    kind: 'offers' | 'publishers';
    id: string;
    overrides: Record<string, unknown>;
  }
) {
  const offers = (
    await db.query(
      'SELECT id,fraud_overrides FROM offers WHERE organization_id=$1',
      [org]
    )
  ).rows;
  const publishers = (
    await db.query(
      'SELECT id,fraud_overrides FROM publishers WHERE organization_id=$1',
      [org]
    )
  ).rows;
  const offerMap = new Map(
    offers.map((r) => [
      r.id,
      change?.kind === 'offers' && change.id === r.id
        ? change.overrides
        : object(r.fraud_overrides),
    ])
  );
  const publisherMap = new Map(
    publishers.map((r) => [
      r.id,
      change?.kind === 'publishers' && change.id === r.id
        ? change.overrides
        : object(r.fraud_overrides),
    ])
  );
  const values = [...offerMap.values(), ...publisherMap.values()].map(
    (override) => ({ ...base, ...override })
  );
  const assignments = (
    await db.query(
      'SELECT offer_id,publisher_id FROM offer_assignments WHERE organization_id=$1',
      [org]
    )
  ).rows;
  for (const a of assignments)
    values.push({
      ...base,
      ...publisherMap.get(a.publisher_id),
      ...offerMap.get(a.offer_id),
    });
  if (values.some((settings) => !policySchema.safeParse(settings).success))
    throw new AppError(
      'invalid_policy_hierarchy',
      'validation',
      'These settings conflict with an inherited offer or publisher policy. Adjust the overrides first.',
      400
    );
}

export const automated = (ua: string | null) =>
  /bot\b|crawler|spider|headlesschrome|phantomjs|python-requests|curl\/|wget\//i.test(
    ua ?? ''
  );
export function ipFingerprint(value: string | null, secret: string) {
  if (!value) return null;
  if (!value.includes(':') && !ipaddr.IPv4.isValidFourPartDecimal(value))
    return null;
  try {
    return createHmac('sha256', secret)
      .update('fraud-ip:' + ipaddr.process(value).toNormalizedString())
      .digest('hex');
  } catch {
    return null;
  }
}
export function sourceFingerprint(value: string) {
  return createHash('sha256').update(value).digest('hex');
}
export async function matchedBlocks(
  db: Queryable,
  org: string,
  ip: string | null,
  source: string | null
) {
  return (
    await db.query<{ id: string; kind: string }>(
      "SELECT id,kind FROM fraud_blocks WHERE organization_id=$1 AND ((kind='ip' AND fingerprint=$2) OR (kind='source' AND fingerprint=$3))",
      [org, ip ?? '', sourceFingerprint(source ?? '')]
    )
  ).rows;
}
export async function clickGate(
  db: Queryable,
  org: string,
  ip: string | null,
  source: string | null,
  ua: string | null,
  assignment?: string
) {
  const policy = await readPolicy(db, org, assignment);
  if (policy.settings.mode === 'monitor') return null;
  const blocks = await matchedBlocks(db, org, ip, source);
  if (blocks.length) return 'fraud_' + blocks[0].kind + '_blocked';
  return policy.settings.block_automated_clicks && automated(ua)
    ? 'fraud_automated_client'
    : null;
}
