import { z } from 'zod';
import type { Database } from '../../platform/database/database.js';
import type { OrganizationActor } from '../memberships/membership-types.js';
import { AppError } from '../../platform/http/shared-error.js';
import { createPublicId } from '../../platform/security/ids.js';
export const analyticsQuery = z.object({
  days: z.coerce
    .number()
    .refine((v) => [7, 30, 90].includes(v))
    .default(30),
  publisher_id: z.string().min(1).max(160).optional(),
  offer_id: z.string().min(1).max(160).optional(),
});
function allow(a: OrganizationActor, write = false) {
  if (
    !(
      write ? ['owner', 'admin'] : ['owner', 'admin', 'manager', 'analyst']
    ).includes(a.membership.role)
  )
    throw new AppError(
      'fraud_forbidden',
      'authorization',
      'Insufficient fraud analytics permissions',
      403
    );
}
export class FraudAnalytics {
  constructor(private db: Database) {}
  async read(a: OrganizationActor, q: z.infer<typeof analyticsQuery>) {
    allow(a);
    const start = new Date();
    start.setUTCHours(0, 0, 0, 0);
    start.setUTCDate(start.getUTCDate() - q.days + 1);
    const params: unknown[] = [a.organizationId, start, new Date()],
      where = [
        'v.organization_id=$1',
        "v.status='finalized'",
        'v.received_at >= $2',
        'v.received_at <= $3',
      ];
    if (q.publisher_id) {
      params.push(q.publisher_id);
      where.push('v.publisher_id=$' + params.length);
    }
    if (q.offer_id) {
      params.push(q.offer_id);
      where.push('v.offer_id=$' + params.length);
    }
    const joins =
      ' FROM conversions v LEFT JOIN traffic_reviews r ON r.conversion_id=v.id AND r.organization_id=v.organization_id JOIN publishers p ON p.id=v.publisher_id AND p.organization_id=v.organization_id JOIN offers o ON o.id=v.offer_id AND o.organization_id=v.organization_id JOIN clicks c ON c.id=v.click_id AND c.organization_id=v.organization_id WHERE ' +
      where.join(' AND ');
    const aggregates =
      "COUNT(*)::int AS finalized,COUNT(r.conversion_id)::int AS flagged,SUM(CASE WHEN r.state='pending' THEN 1 ELSE 0 END)::int AS pending,SUM(CASE WHEN r.state='excluded' THEN 1 ELSE 0 END)::int AS excluded,SUM(CASE WHEN v.verification_state IN ('pending','mismatch','rejected') THEN 1 ELSE 0 END)::int AS unverified,COALESCE(AVG(r.risk_score),0) AS average_score,COALESCE(SUM(CASE WHEN r.state='pending' THEN v.publisher_payout ELSE 0 END),0) AS held_publisher_amount";
    const summary = (
      await this.db.query('SELECT ' + aggregates + joins, params)
    ).rows[0];
    const groups: Record<string, unknown[]> = {};
    for (const kind of ['publishers', 'offers', 'sources']) {
      const id =
          kind === 'publishers'
            ? 'p.id'
            : kind === 'offers'
              ? 'o.id'
              : "COALESCE(c.attribution_utm_source,'')",
        name =
          kind === 'publishers' ? 'p.name' : kind === 'offers' ? 'o.name' : id;
      groups[kind] = (
        await this.db.query(
          'SELECT ' +
            id +
            ' AS id,' +
            name +
            ' AS name,' +
            aggregates +
            joins +
            ' GROUP BY ' +
            [...new Set([id, name])].join(',') +
            ' ORDER BY flagged DESC,finalized DESC,id LIMIT 20',
          params
        )
      ).rows.map((row) => ({
        ...row,
        flagged_rate: row.finalized
          ? Number(((row.flagged / row.finalized) * 100).toFixed(2))
          : 0,
      }));
    }
    const trend = (
      await this.db.query(
        "SELECT timezone('UTC',v.received_at)::date AS date," +
          aggregates +
          joins +
          " GROUP BY timezone('UTC',v.received_at)::date ORDER BY date",
        params
      )
    ).rows;
    return {
      from: start.toISOString().slice(0, 10),
      days: q.days,
      summary,
      ...groups,
      trend,
    };
  }
  async alerts(a: OrganizationActor) {
    allow(a);
    const now = new Date(),
      day = now.toISOString().slice(0, 10),
      hour = new Date(now);
    hour.setUTCMinutes(0, 0, 0);
    const bucket = new Date(Math.floor(now.getTime() / 900000) * 900000),
      previous = new Date(bucket.getTime() - 900000);
    const pending = Number(
      (
        await this.db.query(
          "SELECT COUNT(*)::int AS count FROM traffic_reviews WHERE organization_id=$1 AND state='pending'",
          [a.organizationId]
        )
      ).rows[0].count
    );
    const recent = Number(
      (
        await this.db.query(
          'SELECT COUNT(*)::int AS count FROM traffic_reviews WHERE organization_id=$1 AND created_at >= $2 AND created_at <= $3',
          [a.organizationId, hour, now]
        )
      ).rows[0].count
    );
    const clicks = (
      await this.db.query(
        'SELECT SUM(CASE WHEN clicked_at >= $2 THEN 1 ELSE 0 END)::int AS current,SUM(CASE WHEN clicked_at < $2 THEN 1 ELSE 0 END)::int AS previous FROM clicks WHERE organization_id=$1 AND clicked_at >= $3 AND clicked_at <= $4',
        [a.organizationId, bucket, previous, now]
      )
    ).rows[0];
    const verification = Number(
      (
        await this.db.query(
          "SELECT COUNT(*)::int AS count FROM conversions WHERE organization_id=$1 AND status='finalized' AND verification_state IN ('mismatch','rejected')",
          [a.organizationId]
        )
      ).rows[0].count
    );
    const alerts: {
      id: string;
      kind: string;
      title: string;
      detail: string;
      count: number;
      acknowledged_at?: unknown;
    }[] = [];
    if (pending >= 25)
      alerts.push({
        id: 'review-backlog:' + day,
        kind: 'review_backlog',
        title: 'Review queue needs attention',
        detail: pending + ' conversions are awaiting a fraud decision.',
        count: pending,
      });
    if (recent >= 10)
      alerts.push({
        id: 'review-burst:' + hour.toISOString().slice(0, 13),
        kind: 'review_burst',
        title: 'Unusual review volume',
        detail: recent + ' conversions received risk flags in this UTC hour.',
        count: recent,
      });
    if (
      Number(clicks.current) >= 50 &&
      Number(clicks.current) >= Math.max(1, Number(clicks.previous)) * 3
    )
      alerts.push({
        id: 'click-spike:' + bucket.getTime(),
        kind: 'click_spike',
        title: 'Accepted click volume increased',
        detail:
          clicks.current +
          ' accepted clicks in this 15-minute UTC window versus ' +
          Number(clicks.previous) +
          ' in the previous window.',
        count: Number(clicks.current),
      });
    if (verification >= 5)
      alerts.push({
        id: 'verification-problems:' + day,
        kind: 'verification_problems',
        title: 'Advertiser records need reconciliation',
        detail:
          verification +
          ' conversions have mismatched or rejected advertiser evidence.',
        count: verification,
      });
    if (alerts.length) {
      const acks = (
        await this.db.query(
          'SELECT alert_id,acknowledged_at FROM fraud_alert_acknowledgements WHERE organization_id=$1 AND alert_id IN (' +
            alerts.map((_, i) => '$' + (i + 2)).join(',') +
            ')',
          [a.organizationId, ...alerts.map((v) => v.id)]
        )
      ).rows;
      for (const alert of alerts)
        alert.acknowledged_at =
          acks.find((v) => v.alert_id === alert.id)?.acknowledged_at ?? null;
    }
    return {
      alerts,
      unread: alerts.filter((v) => !v.acknowledged_at).length,
      checked_at: now.toISOString(),
    };
  }
  async acknowledge(a: OrganizationActor, id: string) {
    allow(a, true);
    const active = await this.alerts(a);
    if (!active.alerts.some((v) => v.id === id))
      throw new AppError(
        'alert_unavailable',
        'conflict',
        'This alert window is no longer active.',
        409
      );
    await this.db.withTransaction(async (db) => {
      await db.query('SELECT id FROM organizations WHERE id=$1 FOR UPDATE',[a.organizationId]);
      if((await db.query('SELECT alert_id FROM fraud_alert_acknowledgements WHERE organization_id=$1 AND alert_id=$2',[a.organizationId,id])).rows.length)return;

      const inserted = (
        await db.query(
          'INSERT INTO fraud_alert_acknowledgements(organization_id,alert_id,actor_id) VALUES ($1,$2,$3) ON CONFLICT(organization_id,alert_id) DO NOTHING RETURNING alert_id',
          [a.organizationId, id, a.user.id]
        )
      ).rows;
      if (inserted.length)
        await db.query(
          "INSERT INTO audit_logs(id,organization_id,actor_user_id,actor_membership_id,action,entity_type,entity_id,details) VALUES ($1,$2,$3,$4,'fraud_alert_acknowledged','fraud_alert',$5,$6)",
          [
            createPublicId('aud'),
            a.organizationId,
            a.user.id,
            a.membership.id,
            id,
            JSON.stringify({ alert_id: id }),
          ]
        );
    });
    return this.alerts(a);
  }
}
