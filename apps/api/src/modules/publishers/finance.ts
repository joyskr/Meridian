import { z } from 'zod';
import type { Database, Queryable } from '../../platform/database/database.js';
import { AppError } from '../../platform/http/shared-error.js';
import { createPublicId } from '../../platform/security/ids.js';
import type { OrganizationActor } from '../memberships/membership-types.js';
import type { PublisherIdentity } from './workspace.js';

export function minor(value: string | number | null | undefined): bigint {
  const text =
    typeof value === 'number' ? value.toFixed(2) : String(value ?? '0');
  const negative = text.startsWith('-'),
    [whole, fraction = ''] = text.replace(/^[+-]/, '').split('.');
  const amount =
    BigInt(whole || '0') * 100n + BigInt(fraction.padEnd(2, '0').slice(0, 2));
  return negative ? -amount : amount;
}
export function decimal(value: bigint) {
  const abs = value < 0n ? -value : value;
  return (
    (value < 0n ? '-' : '') +
    String(abs / 100n) +
    '.' +
    String(abs % 100n).padStart(2, '0')
  );
}
const missing = () =>
  new AppError(
    'payment_not_found',
    'not_found',
    'Payment record not found',
    404
  );
const denied = () =>
  new AppError(
    'payments_forbidden',
    'authorization',
    'Your agency has disabled access to financial details',
    403
  );
export const confirmationBody = z.object({
  payment_date: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .refine((s) => {
      const d = new Date(s + 'T00:00:00Z');
      return (
        !s.startsWith('0000') &&
        !isNaN(d.getTime()) &&
        d.toISOString().slice(0, 10) === s &&
        s <= new Date().toISOString().slice(0, 10)
      );
    }, 'Choose a real payment date up to today'),
  reference: z.string().trim().min(1).max(160),
});
export const financeQuery = z.object({
  page: z.coerce.number().int().min(0).max(10000000).default(0),
  status: z
    .enum(['all', 'draft', 'approved', 'exported', 'reconciled', 'confirmed'])
    .default('all'),
  format: z.enum(['json', 'csv']).default('json'),
});
type FinanceFilters = z.infer<typeof financeQuery>;
export class PublisherFinance {
  constructor(private db: Database) {}
  private access(user: PublisherIdentity) {
    if (!user.conversions || !user.earnings || !user.payments) throw denied();
  }
  async earnings(user: PublisherIdentity) {
    this.access(user);
    const row = (
      await this.db.query(
        `SELECT SUM(original_amount) AS original_earnings,SUM(adjustments) AS adjustments,SUM(net_amount) AS net_earnings,SUM(confirmed_amount) AS confirmed_payments,
 SUM(CASE WHEN payout_id IS NULL OR batch_status='draft' THEN net_amount ELSE 0 END) AS awaiting_approval,
 SUM(CASE WHEN confirmation_id IS NULL AND batch_status IN ('approved','exported','reconciled') THEN net_amount ELSE 0 END) AS awaiting_payment,
 SUM(CASE WHEN confirmation_id IS NOT NULL THEN net_amount-confirmed_amount ELSE 0 END) AS later_adjustments
 FROM publisher_finance_lines_v2 WHERE publisher_id=$1`,
        [user.publisher_id]
      )
    ).rows[0];
    const amounts = Object.fromEntries(
      Object.entries(row).map(([key, value]) => [
        key,
        decimal(minor(value as string)),
      ])
    );
    return {
      currency: 'USD',
      ...amounts,
      balance: decimal(minor(row.net_earnings) - minor(row.confirmed_payments)),
    };
  }
  async payments(user: PublisherIdentity, q: FinanceFilters, id?: string) {
    this.access(user);
    if (q.format === 'csv' && !user.export_reports)
      throw new AppError(
        'statement_forbidden',
        'authorization',
        'Your agency has disabled statement downloads',
        403
      );
    if (q.format === 'csv' && !id)
      throw new AppError(
        'statement_required',
        'validation',
        'Select a payment batch to download its statement',
        400
      );
    const params: unknown[] = [user.publisher_id];
    let filter = '';
    if (id) {
      params.push(id);
      filter = ' AND batch_id=$2';
    } else if (q.status === 'confirmed')
      filter = ' AND confirmation_id IS NOT NULL';
    else if (q.status !== 'all') {
      params.push(q.status);
      filter = ' AND batch_status=$2 AND confirmation_id IS NULL';
    }
    const base = `SELECT batch_id,batch_status,batch_created_at,confirmation_id,payment_date,confirmed_at,COUNT(*)::int AS conversions,
 SUM(original_amount) AS original_amount,SUM(adjustments) AS adjustments,SUM(net_amount) AS net_amount,SUM(confirmed_amount) AS confirmed_amount
 FROM publisher_finance_lines_v2 WHERE publisher_id=$1 AND batch_id IS NOT NULL${filter}
 GROUP BY batch_id,batch_status,batch_created_at,confirmation_id,payment_date,confirmed_at`;
    const result = (
      await this.db.query(
        base +
          ' ORDER BY batch_created_at DESC,batch_id' +
          (id ? '' : ` LIMIT 26 OFFSET $${params.push(q.page * 25)}`),
        params
      )
    ).rows;
    const summaries = result.slice(0, id ? 1 : 25).map((r) => ({
      batch_id: r.batch_id,
      status: r.confirmation_id ? 'confirmed' : r.batch_status,
      created_at: r.batch_created_at,
      conversion_count: Number(r.conversions),
      currency: 'USD',
      original_amount: decimal(minor(r.original_amount)),
      adjustments: decimal(minor(r.adjustments)),
      net_amount: decimal(minor(r.net_amount)),
      confirmed_amount: decimal(minor(r.confirmed_amount)),
      balance: decimal(minor(r.net_amount) - minor(r.confirmed_amount)),
      payment_date: r.payment_date
        ? new Date(r.payment_date).toISOString().slice(0, 10)
        : null,
      confirmed_at: r.confirmed_at,
    }));
    if (!id) return { payments: summaries, more: result.length > 25 };
    if (!summaries.length) throw missing();
    const detail = (
      await this.db.query(
        `SELECT f.conversion_id,f.click_id,f.event_type,f.finalized_at,o.name AS offer,f.original_amount,f.adjustments,f.net_amount,f.confirmed_amount
 FROM publisher_finance_lines_v2 f JOIN offers o ON o.id=f.offer_id AND o.organization_id=f.organization_id
 WHERE f.publisher_id=$1 AND f.batch_id=$2 ORDER BY f.finalized_at,f.conversion_id LIMIT $3 OFFSET $4`,
        [
          user.publisher_id,
          id,
          q.format === 'csv' ? 10001 : 26,
          q.format === 'csv' ? 0 : q.page * 25,
        ]
      )
    ).rows;
    if (q.format === 'csv' && detail.length > 10000)
      throw new AppError(
        'statement_too_large',
        'validation',
        'This statement exceeds 10,000 rows. Contact your agency for a statement.',
        413
      );
    const rows = detail.slice(0, q.format === 'csv' ? 10000 : 25).map((r) => ({
      conversion_id: r.conversion_id,
      click_id: r.click_id,
      offer: r.offer,
      event_type: r.event_type,
      finalized_at: new Date(r.finalized_at).toISOString(),
      original_amount: decimal(minor(r.original_amount)),
      adjustments: decimal(minor(r.adjustments)),
      net_amount: decimal(minor(r.net_amount)),
      confirmed_amount: decimal(minor(r.confirmed_amount)),
      balance: decimal(minor(r.net_amount) - minor(r.confirmed_amount)),
    }));
    return {
      payment: summaries[0],
      lines: rows,
      more: q.format !== 'csv' && detail.length > 25,
    };
  }
}
function admin(actor: OrganizationActor) {
  if (!['owner', 'admin'].includes(actor.membership.role))
    throw new AppError(
      'payment_confirmation_forbidden',
      'authorization',
      'Agency owner or admin required',
      403
    );
}
export class PaymentConfirmations {
  constructor(private db: Database) {}
  async read(actor: OrganizationActor, id: string, db: Queryable = this.db) {
    admin(actor);
    if (
      !(
        await db.query(
          'SELECT id FROM payout_batches WHERE organization_id=$1 AND id=$2',
          [actor.organizationId, id]
        )
      ).rows.length
    )
      throw missing();
    const row = (
      await db.query(
        'SELECT id,payment_date,reference,created_at FROM payout_payment_confirmations WHERE organization_id=$1 AND batch_id=$2',
        [actor.organizationId, id]
      )
    ).rows[0];
    if (!row) return { confirmation: null };
    const amount = (
      await db.query(
        'SELECT SUM(amount) AS total FROM payout_payment_lines WHERE confirmation_id=$1',
        [row.id]
      )
    ).rows[0].total;
    return {
      confirmation: {
        id: row.id,
        batch_id: id,
        payment_date: new Date(row.payment_date).toISOString().slice(0, 10),
        reference: row.reference,
        confirmed_at: row.created_at,
        amount: decimal(minor(amount)),
        currency: 'USD',
      },
    };
  }
  async confirm(
    actor: OrganizationActor,
    id: string,
    input: z.infer<typeof confirmationBody>
  ) {
    admin(actor);
    return this.db.withTransaction(async (db) => {
      const batch = (
        await db.query(
          'SELECT status FROM payout_batches WHERE organization_id=$1 AND id=$2 FOR UPDATE',
          [actor.organizationId, id]
        )
      ).rows[0];
      if (!batch) throw missing();
      if (
        (
          await db.query(
            'SELECT id FROM payout_payment_confirmations WHERE organization_id=$1 AND batch_id=$2',
            [actor.organizationId, id]
          )
        ).rows.length
      )
        return this.read(actor, id, db);
      if (batch.status !== 'reconciled')
        throw new AppError(
          'payment_not_reconciled',
          'business_rule',
          'Reconcile the batch before confirming payment',
          422
        );
      await db.query(
        'SELECT id FROM payouts WHERE organization_id=$1 AND batch_id=$2 ORDER BY id FOR UPDATE',
        [actor.organizationId, id]
      );
      const amounts = (
        await db.query(
          `SELECT p.id,p.publisher_payout+COALESCE(a.delta,0) AS amount FROM payouts p LEFT JOIN (
 SELECT payout_id,organization_id,SUM(CASE WHEN adjustment_type='positive' THEN adjustment_amount ELSE -adjustment_amount END) AS delta FROM payout_adjustments GROUP BY payout_id,organization_id
 ) a ON a.payout_id=p.id AND a.organization_id=p.organization_id WHERE p.organization_id=$1 AND p.batch_id=$2`,
          [actor.organizationId, id]
        )
      ).rows;
      if (
        !amounts.length ||
        amounts.some((r) => minor(r.amount) < 0n) ||
        amounts.reduce((sum, r) => sum + minor(r.amount), 0n) <= 0n
      )
        throw new AppError(
          'invalid_payment_amount',
          'business_rule',
          'Payment confirmation requires nonnegative payout lines and a positive batch total',
          422
        );
      const confirmation = createPublicId('pay');
      await db.query(
        'INSERT INTO payout_payment_confirmations(id,organization_id,batch_id,payment_date,reference,confirmed_by_membership_id) VALUES ($1,$2,$3,$4,$5,$6)',
        [
          confirmation,
          actor.organizationId,
          id,
          input.payment_date,
          input.reference,
          actor.membership.id,
        ]
      );
      for (const row of amounts)
        await db.query(
          'INSERT INTO payout_payment_lines(payout_id,confirmation_id,amount) VALUES ($1,$2,$3)',
          [row.id, confirmation, decimal(minor(row.amount))]
        );
      await db.query(
        'INSERT INTO audit_logs(id,organization_id,actor_user_id,actor_membership_id,action,entity_type,entity_id,details) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)',
        [
          createPublicId('aud'),
          actor.organizationId,
          actor.user.id,
          actor.membership.id,
          'payout_payment_confirm',
          'payout_batch',
          id,
          JSON.stringify({
            before: null,
            after: {
              confirmation_id: confirmation,
              payment_date: input.payment_date,
            },
            metadata: { reference: input.reference },
          }),
        ]
      );
      return this.read(actor, id, db);
    });
  }
}
