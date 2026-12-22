import { z } from 'zod';
import type { Database, Queryable } from '../../platform/database/database.js';
import type { OrganizationActor } from '../memberships/membership-types.js';
import type { ConversionRecord } from '../conversions/conversion-types.js';
import { object } from '../fraud/policy.js';
import { minor, decimal } from '../publishers/finance.js';
import { AppError } from '../../platform/http/shared-error.js';
import { createPublicId } from '../../platform/security/ids.js';
import { enqueueCallback } from '../tracking/callbacks.js';
export const money = z
  .string()
  .regex(/^\d{1,12}(\.\d{1,2})?$/)
  .transform((s) => decimal(minor(s)));
const code = z.string().regex(/^[a-z][a-z0-9_]{0,39}$/);
const id = z.string().trim().min(1).max(160);
const seconds = (minimum: number) =>
  z
    .preprocess(
      (value) =>
        typeof value === 'string' && /^\d+$/.test(value)
          ? Number(value)
          : value,
      z.number().int().min(minimum).max(31536000)
    )
    .optional();
export const payloadSchema = z
  .object({
    transaction_amount: money.optional(),
    currency: z.literal('USD').optional(),
    play_seconds: seconds(0),
    video_seconds: seconds(1),
  })
  .strict();
export const eventRule = z
  .object({
    event_type: code,
    kind: z.enum(['event', 'transaction', 'video']),
    min_amount: money.nullable().default(null),
    min_completion_percent: z.number().min(1).max(100).default(100),
  })
  .strict();
export const rulesSchema = z
  .object({ events: z.array(eventRule).max(40).default([]) })
  .strict()
  .refine(
    (p) => new Set(p.events.map((e) => e.event_type)).size === p.events.length,
    'Each event may appear only once'
  );
export const rulesBody = z
  .object({
    version: z.number().int().min(0),
    events: z.array(eventRule).max(40),
  })
  .strict();
export const receiptSchema = z
  .object({
    external_event_id: id,
    event_type: code,
    click_id: id,
    decision: z.enum(['approved', 'rejected']),
    transaction_amount: money.nullable().default(null),
    currency: z.literal('USD').default('USD'),
    play_seconds: z
      .number()
      .int()
      .min(0)
      .max(31536000)
      .nullable()
      .default(null),
    video_seconds: z
      .number()
      .int()
      .min(1)
      .max(31536000)
      .nullable()
      .default(null),
  })
  .strict()
  .refine(
    (r) =>
      r.play_seconds === null ||
      r.video_seconds === null ||
      r.play_seconds <= r.video_seconds,
    'Play time cannot exceed video duration'
  );
export const importBody = z
  .object({
    reference: z.string().trim().min(1).max(160),
    records: z.array(receiptSchema).min(1).max(100),
  })
  .strict();
type Receipt = z.infer<typeof receiptSchema>;
function allow(actor: OrganizationActor, write = false) {
  if (
    !(
      write ? ['owner', 'admin'] : ['owner', 'admin', 'manager', 'analyst']
    ).includes(actor.membership.role)
  )
    throw new AppError(
      'verification_forbidden',
      'authorization',
      'Insufficient verification permissions',
      403
    );
}
function notFound() {
  return new AppError(
    'not_found',
    'not_found',
    'Verification target not found',
    404
  );
}
async function audit(
  db: Queryable,
  a: OrganizationActor,
  action: string,
  target: string,
  details: unknown
) {
  await db.query(
    'INSERT INTO audit_logs(id,organization_id,actor_user_id,actor_membership_id,action,entity_type,entity_id,details) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
    [
      createPublicId('aud'),
      a.organizationId,
      a.user.id,
      a.membership.id,
      action,
      'verification',
      target,
      JSON.stringify(details),
    ]
  );
}
export async function verifyConversion(
  db: Queryable,
  input: ConversionRecord,
  initialize = false
) {
  const row = (
    await db.query(
      'SELECT * FROM conversions WHERE organization_id=$1 AND id=$2',
      [input.organization_id, input.id]
    )
  ).rows[0];
  if (!row || row.status !== 'finalized') return;
  let requirement = object(row.verification_requirement);
  if (initialize && !row.verification_initialized) {
    const offer = (
      await db.query(
        'SELECT verification_rules,verification_version FROM offers WHERE organization_id=$1 AND id=$2',
        [row.organization_id, row.offer_id]
      )
    ).rows[0];
    const rule = rulesSchema
      .parse(object(offer.verification_rules))
      .events.find((r) => r.event_type === row.event_type);
    requirement = rule
      ? { ...rule, version: offer.verification_version }
      : null;
    await db.query(
      'UPDATE conversions SET verification_requirement=$2,verification_initialized=true WHERE id=$1',
      [row.id, requirement ? JSON.stringify(requirement) : null]
    );
  } else if (!row.verification_requirement) return;
  if (!requirement?.kind) return;
  const claim = payloadSchema.parse(object(row.verification_payload));
  const receipt = row.external_event_id
    ? (
        await db.query(
          'SELECT * FROM advertiser_receipts WHERE organization_id=$1 AND advertiser_id=$2 AND external_event_id=$3 AND event_type=$4',
          [
            row.organization_id,
            row.advertiser_id,
            row.external_event_id,
            row.event_type,
          ]
        )
      ).rows[0]
    : null;
  let state = 'pending',
    reason = row.external_event_id
      ? 'record_missing'
      : 'external_event_id_required';
  if (receipt) {
    state = 'verified';
    reason = 'record_matched';
    if (receipt.click_id !== row.click_id) {
      state = 'mismatch';
      reason = 'click_mismatch';
    } else if (receipt.decision === 'rejected') {
      state = 'rejected';
      reason = 'advertiser_record_rejected';
    } else if (requirement.kind === 'transaction') {
      if (
        claim.transaction_amount === undefined ||
        claim.currency !== 'USD' ||
        receipt.transaction_amount === null ||
        receipt.currency !== 'USD' ||
        minor(claim.transaction_amount) !== minor(receipt.transaction_amount)
      ) {
        state = 'mismatch';
        reason = 'transaction_value_mismatch';
      } else if (
        requirement.min_amount !== null &&
        minor(receipt.transaction_amount) < minor(requirement.min_amount)
      ) {
        state = 'mismatch';
        reason = 'transaction_below_minimum';
      }
    } else if (requirement.kind === 'video') {
      if (
        !claim.video_seconds ||
        claim.play_seconds === undefined ||
        !receipt.video_seconds ||
        receipt.play_seconds === null ||
        claim.video_seconds !== receipt.video_seconds ||
        claim.play_seconds > receipt.play_seconds ||
        (claim.play_seconds / claim.video_seconds) * 100 <
          requirement.min_completion_percent ||
        (receipt.play_seconds / receipt.video_seconds) * 100 <
          requirement.min_completion_percent
      ) {
        state = 'mismatch';
        reason = 'video_completion_mismatch';
      }
    }
  }
  if (
    row.verification_state === state &&
    object(row.verification_result).receipt_id === (receipt?.id ?? null)
  )
    return;
  if (
    (
      await db.query(
        'SELECT id FROM payouts WHERE organization_id=$1 AND conversion_id=$2',
        [row.organization_id, row.id]
      )
    ).rows.length
  )
    throw new AppError(
      'verification_payout_locked',
      'conflict',
      'This conversion is reserved in a payout batch.',
      409
    );
  const result = {
    reason,
    receipt_id: receipt?.id ?? null,
    reference: receipt?.reference ?? null,
    checked_at: new Date().toISOString(),
  };
  await db.query(
    'UPDATE conversions SET verification_state=$2,verification_result=$3 WHERE id=$1',
    [row.id, state, JSON.stringify(result)]
  );
  if (state === 'verified') {
    if (!initialize) await enqueueCallback(db, row as ConversionRecord);
  } else
    await db.query(
      "UPDATE publisher_callbacks SET state='cancelled' WHERE conversion_id=$1 AND state IN ('pending','failed','sending','held')",
      [row.id]
    );
}
export class Verification {
  constructor(private db: Database) {}
  async rules(
    actor: OrganizationActor,
    id: string,
    body?: z.infer<typeof rulesBody>
  ) {
    allow(actor, !!body);
    const read = async (db: Queryable) => {
      const row = (
        await db.query(
          'SELECT id,verification_rules,verification_version FROM offers WHERE organization_id=$1 AND id=$2',
          [actor.organizationId, id]
        )
      ).rows[0];
      if (!row) throw notFound();
      return row;
    };
    if (body)
      await this.db.withTransaction(async (db) => {
        const source = (
          await db.query(
            'SELECT advertiser_id FROM offers WHERE organization_id=$1 AND id=$2',
            [actor.organizationId, id]
          )
        ).rows[0];
        if (!source) throw notFound();
        await db.query('SELECT id FROM advertisers WHERE id=$1 FOR UPDATE', [
          source.advertiser_id,
        ]);
        await db.query('SELECT id FROM offers WHERE id=$1 FOR UPDATE', [id]);
        const old = await read(db),
          rules = rulesSchema.parse({ events: body.events });
        if (body.version !== old.verification_version)
          throw new AppError(
            'stale_verification_rules',
            'conflict',
            'Rules changed. Refresh before saving.',
            409
          );
        const events = (
          await db.query(
            'SELECT event_code FROM offer_event_definitions WHERE offer_id=$1',
            [id]
          )
        ).rows;
        if (
          rules.events.some(
            (e) => !events.some((v) => v.event_code === e.event_type)
          )
        )
          throw new AppError(
            'unknown_event',
            'validation',
            'Verification rules must use this offer’s event codes.',
            400
          );
        await db.query(
          'UPDATE offers SET verification_rules=$3,verification_version=verification_version+1 WHERE organization_id=$1 AND id=$2',
          [actor.organizationId, id, JSON.stringify(rules)]
        );
        await audit(db, actor, 'verification_rules_updated', id, {
          before: old,
          after: rules,
        });
      });
    const row = await read(this.db);
    return {
      version: row.verification_version,
      ...rulesSchema.parse(object(row.verification_rules)),
    };
  }
  private async advertiser(
    db: Queryable,
    actor: OrganizationActor,
    id: string
  ) {
    const row = (
      await db.query(
        'SELECT id FROM advertisers WHERE organization_id=$1 AND id=$2',
        [actor.organizationId, id]
      )
    ).rows[0];
    if (!row) throw notFound();
  }
  async list(actor: OrganizationActor, id: string, page: number) {
    allow(actor);
    await this.advertiser(this.db, actor, id);
    const rows = (
      await this.db.query(
        'SELECT id,external_event_id,event_type,click_id,decision,transaction_amount,currency,play_seconds,video_seconds,reference,imported_by,created_at FROM advertiser_receipts WHERE organization_id=$1 AND advertiser_id=$2 ORDER BY created_at DESC,id LIMIT 26 OFFSET $3',
        [actor.organizationId, id, page * 25]
      )
    ).rows;
    return { records: rows.slice(0, 25), more: rows.length > 25 };
  }
  private async inspect(
    db: Queryable,
    actor: OrganizationActor,
    advertiser: string,
    body: z.infer<typeof importBody>
  ) {
    const rows: {
        record: Receipt;
        duplicate: boolean;
        error: string | null;
      }[] = [],
      seen = new Set<string>();
    for (const record of body.records) {
      const key = JSON.stringify([record.external_event_id, record.event_type]);
      const click = (
        await db.query(
          'SELECT offer_id FROM clicks WHERE organization_id=$1 AND advertiser_id=$2 AND id=$3',
          [actor.organizationId, advertiser, record.click_id]
        )
      ).rows[0];
      const event = click
        ? (
            await db.query(
              'SELECT event_code FROM offer_event_definitions WHERE offer_id=$1 AND event_code=$2',
              [click.offer_id, record.event_type]
            )
          ).rows[0]
        : null;
      const existing = (
        await db.query(
          'SELECT * FROM advertiser_receipts WHERE organization_id=$1 AND advertiser_id=$2 AND external_event_id=$3 AND event_type=$4',
          [
            actor.organizationId,
            advertiser,
            record.external_event_id,
            record.event_type,
          ]
        )
      ).rows[0];
      const equal =
        existing &&
        Object.entries(record).every(([k, v]) =>
          k === 'transaction_amount'
            ? v === null
              ? existing[k] === null
              : existing[k] !== null &&
                minor(String(existing[k])) === minor(v as string)
            : existing[k] === v
        );
      const error = seen.has(key)
        ? 'Duplicate upload identity'
        : !click
          ? 'Click not found for this advertiser'
          : !event
            ? 'Event not registered on this offer'
            : existing && !equal
              ? 'An immutable receipt already exists with different values'
              : null;
      rows.push({ record, duplicate: !!equal, error });
      seen.add(key);
    }
    return { rows, valid: rows.every((r) => !r.error) };
  }
  async preview(
    actor: OrganizationActor,
    id: string,
    body: z.infer<typeof importBody>
  ) {
    allow(actor, true);
    await this.advertiser(this.db, actor, id);
    return this.inspect(this.db, actor, id, body);
  }
  async import(
    actor: OrganizationActor,
    id: string,
    body: z.infer<typeof importBody>
  ) {
    allow(actor, true);
    return this.db.withTransaction(async (db) => {
      await this.advertiser(db, actor, id);
      await db.query('SELECT id FROM advertisers WHERE id=$1 FOR UPDATE', [id]);
      const preview = await this.inspect(db, actor, id, body);
      if (!preview.valid)
        throw new AppError(
          'invalid_receipt_batch',
          'validation',
          'Correct the preview errors before importing.',
          400,
          { rows: preview.rows }
        );
      let imported = 0;
      for (const { record, duplicate } of preview.rows) {
        if (!duplicate) {
          const receiptId = createPublicId('rcp');
          await db.query(
            'INSERT INTO advertiser_receipts(id,organization_id,advertiser_id,external_event_id,event_type,click_id,decision,transaction_amount,currency,play_seconds,video_seconds,reference,imported_by) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13)',
            [
              receiptId,
              actor.organizationId,
              id,
              record.external_event_id,
              record.event_type,
              record.click_id,
              record.decision,
              record.transaction_amount,
              record.currency,
              record.play_seconds,
              record.video_seconds,
              body.reference,
              actor.user.id,
            ]
          );
          imported++;
        }
        const matches = (
          await db.query<ConversionRecord>(
            "SELECT * FROM conversions WHERE organization_id=$1 AND advertiser_id=$2 AND external_event_id=$3 AND event_type=$4 AND status='finalized'",
            [
              actor.organizationId,
              id,
              record.external_event_id,
              record.event_type,
            ]
          )
        ).rows;
        for (const conversion of matches) {
          await verifyConversion(db, conversion);
        }
      }
      if (imported)
        await audit(db, actor, 'advertiser_receipts_imported', id, {
          reference: body.reference,
          imported,
          identities: body.records.map((r) => ({
            external_event_id: r.external_event_id,
            event_type: r.event_type,
          })),
        });
      return { imported, duplicates: body.records.length - imported };
    });
  }
}
