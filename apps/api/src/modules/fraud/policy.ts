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
export async function readPolicy(db: Queryable, org: string) {
  const row = (
    await db.query(
      'SELECT settings,version FROM fraud_policies WHERE organization_id=$1',
      [org]
    )
  ).rows[0];
  return {
    settings: policySchema.parse(object(row?.settings)),
    version: Number(row?.version ?? 0),
  };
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
  ua: string | null
) {
  const policy = await readPolicy(db, org);
  if (policy.settings.mode === 'monitor') return null;
  const blocks = await matchedBlocks(db, org, ip, source);
  if (blocks.length) return 'fraud_' + blocks[0].kind + '_blocked';
  return policy.settings.block_automated_clicks && automated(ua)
    ? 'fraud_automated_client'
    : null;
}
