import {
  readPolicy,
  automated,
  matchedBlocks,
  object,
} from '../fraud/policy.js';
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
    fraudIpHash?: string | null;
    attribution?: { utm_source: string | null };
  }
) {
  const policy = await readPolicy(db, click.organizationId);
  const flags: string[] = [];
  if (automated(click.requestUserAgent)) flags.push('automated_client');
  const blocks = await matchedBlocks(
    db,
    click.organizationId,
    click.fraudIpHash ?? null,
    click.attribution?.utm_source ?? null
  );
  for (const block of blocks) flags.push('blocked_' + block.kind);
  if (click.requestIpHash) {
    const recent = await db.query(
      'SELECT id FROM clicks WHERE organization_id=$1 AND offer_assignment_id=$2 AND request_ip_hash=$3 AND clicked_at >= $4 AND clicked_at <= $5 LIMIT $6',
      [
        click.organizationId,
        click.assignmentId,
        click.requestIpHash,
        new Date(
          click.clickedAt.getTime() - policy.settings.burst_seconds * 1000
        ),
        click.clickedAt,
        policy.settings.burst_clicks - 1,
      ]
    );
    if (recent.rows.length >= policy.settings.burst_clicks - 1)
      flags.push('ip_burst');
  }
  return {
    signals: flags.join(',') || null,
    policy_version: policy.version,
    settings: policy.settings,
  };
}
const weights: Record<string, number> = {
  automated_client: 70,
  before_click: 70,
  high_conversion_rate: 70,
  repeated_click_conversion: 70,
  ip_burst: 25,
  fast_conversion: 25,
  late_conversion: 25,
  blocked_ip: 100,
  blocked_source: 100,
};

// Called only at first finalization, inside the advertiser-serialized intake transaction.
export async function assessConversion(db: Queryable, row: ConversionRecord) {
  const org = row.organization_id,
    assignment = row.offer_assignment_id,
    id = row.click_id;
  if (!assignment || !id) return;
  const existing = (
    await db.query('SELECT fraud_assessment FROM conversions WHERE id=$1', [
      row.id,
    ])
  ).rows[0];
  if (existing?.fraud_assessment) return;
  const policy = await readPolicy(db, org),
    settings = policy.settings;
  const click = (
    await db.query(
      'SELECT risk_flags,clicked_at,fraud_ip_hash,fraud_click_snapshot,attribution_utm_source FROM clicks WHERE organization_id=$1 AND id=$2',
      [org, id]
    )
  ).rows[0];
  const flags: string[] = click.risk_flags?.split(',') ?? [];
  const latency =
    new Date(row.received_at).getTime() - new Date(click.clicked_at).getTime();
  if (latency < 0) flags.push('before_click');
  else if (latency < settings.min_latency_seconds * 1000)
    flags.push('fast_conversion');
  else if (
    settings.max_latency_hours !== null &&
    latency > settings.max_latency_hours * 3600000
  )
    flags.push('late_conversion');
  const cohort = (
    await db.query(
      `SELECT COUNT(DISTINCT c.id)::int AS clicks,
 COUNT(DISTINCT CASE WHEN r.state IS NULL OR r.state<>'excluded' THEN v.click_id ELSE NULL END)::int AS converted
 FROM clicks c LEFT JOIN conversions v ON v.click_id=c.id AND v.organization_id=c.organization_id AND v.status='finalized' AND v.approval_status<>'rejected' AND v.event_type=$4
 LEFT JOIN traffic_reviews r ON r.conversion_id=v.id AND r.organization_id=v.organization_id
 WHERE c.organization_id=$1 AND c.offer_assignment_id=$2 AND c.clicked_at >= $3 AND c.clicked_at <= $5`,
      [
        org,
        assignment,
        new Date(
          new Date(row.received_at).getTime() -
            settings.cvr_window_hours * 3600000
        ),
        row.event_type,
        row.received_at,
      ]
    )
  ).rows[0];
  if (
    cohort.clicks >= settings.cvr_min_clicks &&
    (cohort.converted / cohort.clicks) * 100 >= settings.cvr_percent
  )
    flags.push('high_conversion_rate');
  let sameClickEvents: number | null = null;
  if (settings.max_conversions_per_click !== null) {
    sameClickEvents = Number(
      (
        await db.query(
          `SELECT COUNT(*)::int AS total FROM conversions v LEFT JOIN traffic_reviews r ON r.conversion_id=v.id AND r.organization_id=v.organization_id WHERE v.organization_id=$1 AND v.click_id=$2 AND v.event_type=$3 AND v.status='finalized' AND v.approval_status<>'rejected' AND (r.state IS NULL OR r.state<>'excluded')`,
          [org, id, row.event_type]
        )
      ).rows[0].total
    );
    if (sameClickEvents > settings.max_conversions_per_click)
      flags.push('repeated_click_conversion');
  }
  const blocks = await matchedBlocks(
    db,
    org,
    click.fraud_ip_hash,
    click.attribution_utm_source
  );
  for (const block of blocks) flags.push('blocked_' + block.kind);
  const signals = [...new Set(flags)],
    score = Math.min(
      100,
      signals.reduce((total, s) => total + (weights[s] ?? 0), 0)
    );
  const evidence = {
    policy: settings,
    click_assessment: object(click.fraud_click_snapshot),
    latency_ms: latency,
    clicks: Number(cohort.clicks),
    converted: Number(cohort.converted),
    same_click_events: sameClickEvents,
    matched_rule_ids: blocks.map((b) => b.id),
    signals: signals.map((signal) => ({
      signal,
      weight: weights[signal] ?? 0,
    })),
  };
  const state =
    settings.mode === 'review' && score >= settings.hold_score
      ? 'pending'
      : 'watch';
  await db.query(
    'UPDATE conversions SET fraud_assessment=$2 WHERE id=$1 AND fraud_assessment IS NULL',
    [
      row.id,
      JSON.stringify({
        score,
        policy_version: policy.version,
        state: signals.length ? state : 'clear',
        evidence,
      }),
    ]
  );
  if (!signals.length) return;
  await db.query(
    'INSERT INTO traffic_reviews(conversion_id,organization_id,signals,latency_ms,clicks,converted,state,risk_score,policy_version,evidence) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10)',
    [
      row.id,
      org,
      signals.join(','),
      latency,
      cohort.clicks,
      cohort.converted,
      state,
      score,
      policy.version,
      JSON.stringify(evidence),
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
