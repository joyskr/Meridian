import { CampaignEngine } from '../campaigns/engine.js';
import { z } from 'zod';
import type { Database } from '../../platform/database/database.js';
import { AppError } from '../../platform/http/shared-error.js';
import { createPublicId } from '../../platform/security/ids.js';
import type { OrganizationActor } from '../memberships/membership-types.js';
import { enqueueCallback } from '../tracking/callbacks.js';
import type { ConversionRecord } from './conversion-types.js';

const date = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((s) => {
    const d = new Date(s + 'T00:00:00Z');
    return (
      !s.startsWith('0000') &&
      !isNaN(d.getTime()) &&
      d.toISOString().slice(0, 10) === s
    );
  }, 'Use a real calendar date');
export const operationsQuery = z.object({
  q: z.string().trim().max(160).default(''),
  approval: z.enum(['all', 'pending', 'approved', 'rejected']).default('all'),
  verification: z
    .enum([
      'all',
      'not_required',
      'pending',
      'verified',
      'rejected',
      'mismatch',
    ])
    .default('all'),
  status: z.enum(['all', 'received', 'finalized', 'rejected']).default('all'),
  advertiser_id: z.string().min(1).max(128).optional(),
  publisher_id: z.string().min(1).max(128).optional(),
  offer_id: z.string().min(1).max(128).optional(),
  event_type: z.string().max(40).optional(),
  from: date.optional(),
  to: date.optional(),
  page: z.coerce.number().int().min(0).max(10000000).default(0),
  format: z.enum(['json', 'csv']).default('json'),
});
export const decisionsBody = z
  .object({
    items: z
      .array(
        z.object({
          id: z.string().min(1).max(128),
          decision: z.enum(['approved', 'rejected']),
          reason: z.string().trim().min(1).max(500),
        })
      )
      .min(1)
      .max(100),
  })
  .refine(
    (b) => new Set(b.items.map((i) => i.id)).size === b.items.length,
    'Each conversion may appear only once'
  );
export const reconciliationBody = z.object({
  records: z
    .array(
      z
        .object({
          id: z.string().min(1).max(128).optional(),
          advertiser_id: z.string().min(1).max(128).optional(),
          external_event_id: z.string().min(1).max(160).optional(),
          decision: z.enum(['approved', 'rejected']),
          reason: z.string().trim().min(1).max(500),
        })
        .refine(
          (r) => !!r.id || (!!r.advertiser_id && !!r.external_event_id),
          'Provide a conversion ID or an advertiser and transaction ID'
        )
    )
    .min(1)
    .max(100),
});
function allow(actor: OrganizationActor, write = false) {
  if (
    !(
      write ? ['owner', 'admin'] : ['owner', 'admin', 'manager', 'analyst']
    ).includes(actor.membership.role)
  )
    throw new AppError(
      'conversion_operations_forbidden',
      'authorization',
      'Insufficient conversion permissions',
      403
    );
}
export class ConversionOperations {
  constructor(private db: Database) {}
  async list(actor: OrganizationActor, q: z.infer<typeof operationsQuery>) {
    allow(actor);
    const params: unknown[] = [actor.organizationId],
      where = ['c.organization_id=$1'];
    function value(fragment: string, input: unknown) {
      params.push(input);
      where.push(fragment.replace('?', '$' + params.length));
    }
    if (q.q) {
      params.push(q.q);
      const exact = '$' + params.length;
      params.push('%' + q.q.replace(/[\\%_]/g, (c) => '\\' + c) + '%');
      const partial = '$' + params.length;
      where.push(
        '(c.id=' +
          exact +
          ' OR c.external_event_id=' +
          exact +
          ' OR c.click_id=' +
          exact +
          ' OR c.idempotency_key=' +
          exact +
          ' OR c.id ILIKE ' +
          partial +
          ' OR c.external_event_id ILIKE ' +
          partial +
          ' OR c.click_id ILIKE ' +
          partial +
          ' OR c.idempotency_key ILIKE ' +
          partial +
          ')'
      );
    }
    if (q.approval !== 'all') {
      where.push("c.status='finalized'");
      value('c.approval_status=?', q.approval);
    }
    if (q.verification && q.verification !== 'all') {
      where.push("c.status='finalized'");
      value('c.verification_state=?', q.verification);
    }
    if (q.status !== 'all') value('c.status=?', q.status);
    for (const key of [
      'advertiser_id',
      'publisher_id',
      'offer_id',
      'event_type',
    ] as const)
      if (q[key]) value('c.' + key + '=?', q[key]);
    if (q.from) value('c.received_at >= ?', new Date(q.from + 'T00:00:00Z'));
    if (q.to)
      value(
        'c.received_at < ?',
        new Date(new Date(q.to + 'T00:00:00Z').getTime() + 86400000)
      );
    if (q.from && q.to && q.from > q.to)
      throw new AppError(
        'invalid_date_range',
        'validation',
        'The start date must be on or before the end date',
        400
      );
    const source =
      'FROM conversions c JOIN advertisers d ON d.id=c.advertiser_id AND d.organization_id=c.organization_id LEFT JOIN offers o ON o.id=c.offer_id AND o.organization_id=c.organization_id LEFT JOIN publishers p ON p.id=c.publisher_id AND p.organization_id=c.organization_id WHERE ' +
      where.join(' AND ');
    const totals = (
      await this.db.query(
        'SELECT c.status,c.approval_status,COUNT(*)::int AS count ' +
          source +
          ' GROUP BY c.status,c.approval_status',
        params
      )
    ).rows;
    params.push(
      q.format === 'csv' ? 10001 : 26,
      q.format === 'csv' ? 0 : q.page * 25
    );
    const result = (
      await this.db.query<ConversionRecord & { approval_status: string }>(
        `SELECT c.id,c.advertiser_id,c.offer_id,c.publisher_id,c.click_id,c.external_event_id,c.idempotency_key,c.event_type,c.status,c.rejection_reason,c.approval_status,c.verification_state,c.verification_result,c.verification_payload,c.verification_requirement,c.attribution_method,c.attribution_hours,c.advertiser_payout,c.publisher_payout,c.conversion_visible_to_publisher,c.postback_eligible,c.received_at,c.finalized_at,d.name AS advertiser,o.name AS offer,p.name AS publisher ${source}
 ORDER BY c.received_at DESC,c.id DESC LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params
      )
    ).rows;
    if (q.format === 'csv' && result.length > 10000)
      throw new AppError(
        'export_too_large',
        'validation',
        'Narrow filters to export up to 10,000 conversions',
        413
      );
    return {
      conversions: result
        .slice(0, q.format === 'csv' ? 10000 : 25)
        .map((r) => ({
          ...r,
          approval_status:
            r.status === 'finalized' ? r.approval_status : 'not_applicable',
        })),
      more: q.format !== 'csv' && result.length > 25,
      counts: totals,
    };
  }
  async history(actor: OrganizationActor, id: string) {
    allow(actor);
    const row = (
      await this.db.query(
        'SELECT id FROM conversions WHERE organization_id=$1 AND id=$2',
        [actor.organizationId, id]
      )
    ).rows[0];
    if (!row)
      throw new AppError('not_found', 'not_found', 'Conversion not found', 404);
    return {
      deliveries: (
        await this.db.query(
          'SELECT state,attempts,http_status,created_at FROM publisher_callbacks WHERE organization_id=$1 AND conversion_id=$2',
          [actor.organizationId, id]
        )
      ).rows,
      history: (
        await this.db.query(
          "SELECT action,details,created_at FROM audit_logs WHERE organization_id=$1 AND entity_id=$2 AND entity_type='conversion' ORDER BY created_at DESC LIMIT 50",
          [actor.organizationId, id]
        )
      ).rows.map((r) => ({ ...r, details: JSON.parse(r.details) })),
    };
  }
  async preview(
    actor: OrganizationActor,
    body: z.infer<typeof reconciliationBody>
  ) {
    allow(actor, true);
    const rows = [];
    const seen = new Set<string>();
    for (const record of body.records) {
      const matches = (
        await this.db.query(
          'SELECT id,status,approval_status,advertiser_id,external_event_id,event_type FROM conversions WHERE organization_id=$1 AND ' +
            (record.id ? 'id=$2' : 'advertiser_id=$2 AND external_event_id=$3'),
          record.id
            ? [actor.organizationId, record.id]
            : [
                actor.organizationId,
                record.advertiser_id,
                record.external_event_id,
              ]
        )
      ).rows;
      const row = matches[0];
      const reserved = row
        ? (
            await this.db.query(
              'SELECT id FROM payouts WHERE organization_id=$1 AND conversion_id=$2',
              [actor.organizationId, row.id]
            )
          ).rows.length > 0
        : false;
      const error =
        matches.length !== 1
          ? 'Conversion not found or ambiguous'
          : (record.advertiser_id &&
                record.advertiser_id !== row.advertiser_id) ||
              (record.external_event_id &&
                record.external_event_id !== row.external_event_id)
            ? 'Supplied references do not match the conversion'
            : seen.has(row.id)
              ? 'Duplicate reconciliation row'
              : row.status !== 'finalized'
                ? 'Conversion has not finalized'
                : reserved
                  ? 'Conversion is reserved in a payout batch'
                  : null;
      if (row) seen.add(row.id);
      rows.push({
        id: row?.id ?? null,
        event_type: row?.event_type ?? null,
        current: row?.approval_status ?? null,
        decision: record.decision,
        reason: record.reason,
        error,
      });
    }
    return { rows, valid: rows.every((r) => !r.error) };
  }
  async decide(actor: OrganizationActor, body: z.infer<typeof decisionsBody>) {
    allow(actor, true);
    await this.db.withTransaction(async (db) => {
      // A stable lock order covers both ingestion/capacity changes and decision changes.
      const entities = (
        await db.query(
          'SELECT id,advertiser_id FROM conversions WHERE organization_id=$1 AND id IN (' +
            body.items.map((_, i) => '$' + (i + 2)).join(',') +
            ')',
          [actor.organizationId, ...body.items.map((i) => i.id)]
        )
      ).rows;
      if (entities.length !== body.items.length)
        throw new AppError(
          'not_found',
          'not_found',
          'One or more conversions were not found',
          404
        );
      for (const advertiser of [
        ...new Set(entities.map((r) => String(r.advertiser_id))),
      ].sort())
        await db.query('SELECT id FROM advertisers WHERE id=$1 FOR UPDATE', [
          advertiser,
        ]);
      const changes: {
        row: ConversionRecord & { approval_status: string };
        item: z.infer<typeof decisionsBody>['items'][number];
      }[] = [];
      for (const item of [...body.items].sort((a, b) =>
        a.id.localeCompare(b.id)
      )) {
        const row = (
          await db.query<ConversionRecord & { approval_status: string }>(
            'SELECT * FROM conversions WHERE organization_id=$1 AND id=$2 FOR UPDATE',
            [actor.organizationId, item.id]
          )
        ).rows[0];
        if (row.status !== 'finalized')
          throw new AppError(
            'conversion_not_finalized',
            'conflict',
            'Only finalized conversions can be approved or rejected',
            409
          );
        if (row.approval_status === item.decision) continue;
        if (
          (
            await db.query('SELECT id FROM payouts WHERE conversion_id=$1', [
              row.id,
            ])
          ).rows.length
        )
          throw new AppError(
            'conversion_payout_locked',
            'conflict',
            'Remove a draft payout reservation before changing approval. Committed payouts require a financial adjustment.',
            409
          );
        changes.push({ row, item });
      }
      for (const { row, item } of changes) {
        if (
          item.decision === 'approved' &&
          row.approval_status === 'rejected'
        ) {
          const engine = new CampaignEngine(db);
          const campaign = await engine.load(row.offer_assignment_id!, true);
          const limit = await engine.capacity(
            campaign,
            new Date(row.received_at),
            row.id,
            row.advertiser_payout!,
            changes.map(({ row, item }) => ({ row, decision: item.decision }))
          );
          if (limit)
            throw new AppError(
              'capacity_unavailable',
              'conflict',
              'Campaign capacity is no longer available for this conversion',
              409,
              { reason: limit }
            );
        }
      }
      for (const { row, item } of changes) {
        await db.query(
          'UPDATE conversions SET approval_status=$2,updated_at=NOW() WHERE id=$1',
          [row.id, item.decision]
        );
        if (item.decision === 'approved') await enqueueCallback(db, row, true);
        else
          await db.query(
            "UPDATE publisher_callbacks SET state='cancelled' WHERE conversion_id=$1 AND state IN ('pending','failed','sending','held')",
            [row.id]
          );
        await db.query(
          'INSERT INTO audit_logs(id,organization_id,actor_user_id,actor_membership_id,action,entity_type,entity_id,details) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
          [
            createPublicId('aud'),
            actor.organizationId,
            actor.user.id,
            actor.membership.id,
            'conversion_approval',
            'conversion',
            row.id,
            JSON.stringify({
              before: { approval_status: row.approval_status },
              after: { approval_status: item.decision },
              metadata: { reason: item.reason },
            }),
          ]
        );
      }
    });
    return { updated: body.items.map((r) => r.id) };
  }
}
