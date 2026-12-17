import { enqueueCallback } from './callbacks.js';
import type { Database, Queryable } from '../../platform/database/database.js';
import { AppError } from '../../platform/http/shared-error.js';
import { createPublicId } from '../../platform/security/ids.js';
import type { OrganizationActor } from '../memberships/membership-types.js';
import type { ConversionRecord } from '../conversions/conversion-types.js';

export async function clickFlags(
  db: Queryable,
  click: {
    organizationId: string;
    assignmentId: string;
    requestIpHash: string | null;
    requestUserAgent: string | null;
    clickedAt: Date;
  }
) {
  const flags: string[] = [];
  if (
    /bot\b|crawler|spider|headlesschrome|phantomjs|python-requests|curl\/|wget\//i.test(
      click.requestUserAgent ?? ''
    )
  )
    flags.push('automated_client');
  if (click.requestIpHash) {
    const recent = await db.query(
      'SELECT id FROM clicks WHERE organization_id=$1 AND offer_assignment_id=$2 AND request_ip_hash=$3 AND clicked_at >= $4 LIMIT 9',
      [
        click.organizationId,
        click.assignmentId,
        click.requestIpHash,
        new Date(click.clickedAt.getTime() - 60000),
      ]
    );
    if (recent.rows.length >= 9) flags.push('ip_burst');
  }
  return flags.join(',') || null;
}

// Called once, inside the transaction that first finalizes this conversion.
export async function assessConversion(db: Queryable, row: ConversionRecord) {
  const {
    organization_id: org,
    offer_assignment_id: assignment,
    click_id: id,
  } = row;
  if (!assignment || !id) return;
  const click = (
    await db.query(
      'SELECT risk_flags,clicked_at FROM clicks WHERE organization_id=$1 AND id=$2',
      [org, id]
    )
  ).rows[0];
  const flags: string[] = click.risk_flags?.split(',') ?? [];
  const latency = row.received_at.getTime() - click.clicked_at.getTime();
  if (latency < 0) flags.push('before_click');
  else if (latency < 2000) flags.push('fast_conversion');
  // Count each click only once per event, even when it generated multiple orders.
  const cohort = (
    await db.query(
      `SELECT count(DISTINCT c.id)::int AS clicks,count(DISTINCT v.click_id)::int AS converted
 FROM clicks c LEFT JOIN conversions v ON v.click_id=c.id AND v.organization_id=c.organization_id AND v.status='finalized' AND v.event_type=$4
 WHERE c.organization_id=$1 AND c.offer_assignment_id=$2 AND c.clicked_at >= $3`,
      [org, assignment, new Date(Date.now() - 86400000), row.event_type]
    )
  ).rows[0];
  if (cohort.clicks >= 20 && cohort.converted / cohort.clicks >= 0.8)
    flags.push('high_conversion_rate');
  if (!flags.length) return;
  const hold =
    flags.length > 1 ||
    flags.some((f) =>
      ['automated_client', 'before_click', 'high_conversion_rate'].includes(f)
    );
  await db.query(
    'INSERT INTO traffic_reviews(conversion_id,organization_id,signals,latency_ms,clicks,converted,state) VALUES ($1,$2,$3,$4,$5,$6,$7)',
    [
      row.id,
      org,
      flags.join(','),
      latency,
      cohort.clicks,
      cohort.converted,
      hold ? 'pending' : 'watch',
    ]
  );
}

export class TrafficReview {
  constructor(private db: Database) {}
  async list(actor: OrganizationActor, state: string, offset: number) {
    if (
      !['owner', 'admin', 'manager', 'analyst'].includes(actor.membership.role)
    )
      throw forbidden();
    const org = actor.organizationId;
    const counts = await this.db.query(
      'SELECT state,count(*)::int AS total FROM traffic_reviews WHERE organization_id=$1 GROUP BY state',
      [org]
    );
    const results =
      state === 'clicks'
        ? await this.db.query(
            `SELECT c.id AS click_id,c.risk_flags AS signals,c.clicked_at AS created_at,p.name AS publisher,o.name AS offer FROM clicks c JOIN publishers p ON p.id=c.publisher_id JOIN offers o ON o.id=c.offer_id WHERE c.organization_id=$1 AND c.risk_flags IS NOT NULL ORDER BY c.clicked_at DESC,c.id LIMIT 26 OFFSET $2`,
            [org, offset]
          )
        : await this.db.query(
            `SELECT r.*,v.click_id,v.event_type,v.publisher_payout,p.name AS publisher,o.name AS offer
 FROM traffic_reviews r JOIN conversions v ON v.id=r.conversion_id AND v.organization_id=r.organization_id JOIN publishers p ON p.id=v.publisher_id JOIN offers o ON o.id=v.offer_id
 WHERE r.organization_id=$1 AND r.state=$2 ORDER BY r.created_at DESC,r.conversion_id LIMIT 26 OFFSET $3`,
            [org, state, offset]
          );
    return {
      counts: Object.fromEntries(counts.rows.map((r) => [r.state, r.total])),
      items: results.rows.slice(0, 25),
      more: results.rows.length > 25,
    };
  }
  async decide(
    actor: OrganizationActor,
    id: string,
    state: 'released' | 'excluded',
    note: string
  ) {
    if (!['owner', 'admin'].includes(actor.membership.role)) throw forbidden();
    return this.db.withTransaction(async (db) => {
      const changed = await db.query(
        "UPDATE traffic_reviews SET state=$1,reviewer_id=$2,reviewed_at=NOW(),note=$3 WHERE organization_id=$4 AND conversion_id=$5 AND state='pending' RETURNING conversion_id",
        [state, actor.user.id, note, actor.organizationId, id]
      );
      if (!changed.rows.length)
        throw new AppError(
          'review_unavailable',
          'conflict',
          'No pending review found. Refresh the queue.',
          409
        );
      // Pre-portal jobs can already exist for held conversions. Preserve their idempotency key.
      await db.query(
        "UPDATE publisher_callbacks SET state=$1,next_attempt=NOW() WHERE organization_id=$2 AND conversion_id=$3 AND state='held'",
        [
          state === 'released' ? 'pending' : 'cancelled',
          actor.organizationId,
          id,
        ]
      );
      if (state === 'released') {
        const conversion = (
          await db.query<ConversionRecord>(
            "SELECT * FROM conversions WHERE id=$1 AND organization_id=$2 AND status='finalized'",
            [id, actor.organizationId]
          )
        ).rows[0];
        if (conversion) await enqueueCallback(db, conversion);
      }
      await db.query(
        `INSERT INTO audit_logs(id,organization_id,actor_user_id,actor_membership_id,action,entity_type,entity_id,details) VALUES ($1,$2,$3,$4,'traffic_review','conversion',$5,$6)`,
        [
          createPublicId('aud'),
          actor.organizationId,
          actor.user.id,
          actor.membership.id,
          id,
          JSON.stringify({
            before: { state: 'pending' },
            after: { state },
            metadata: { note },
          }),
        ]
      );
      return { conversion_id: id, state };
    });
  }
}
function forbidden() {
  return new AppError(
    'review_forbidden',
    'authorization',
    'Insufficient traffic review permissions',
    403
  );
}
