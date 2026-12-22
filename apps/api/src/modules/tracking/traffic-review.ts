import type { ReviewFilters } from '../fraud/review-query.js';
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
  const policy = await readPolicy(db, click.organizationId, click.assignmentId);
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
    policy_sources: policy.sources,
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
  const policy = await readPolicy(db, org, assignment),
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
    policy_sources: policy.sources,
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
  async list(
    actor: OrganizationActor,
    state: string,
    offset: number,
    filters: ReviewFilters = {}
  ) {
    if (
      !['owner', 'admin', 'manager', 'analyst'].includes(actor.membership.role)
    )
      throw forbidden();
    const clicked = state === 'clicks',
      params: unknown[] = [actor.organizationId],
      where = [
        clicked
          ? 'c.organization_id=$1 AND c.risk_flags IS NOT NULL'
          : 'r.organization_id=$1',
      ];
    const add = (sql: string, value: unknown) => {
      params.push(value);
      where.push(sql.replaceAll('?', '$' + params.length));
    };
    if (filters.publisher_id)
      add((clicked ? 'c' : 'v') + '.publisher_id=?', filters.publisher_id);
    if (filters.offer_id)
      add((clicked ? 'c' : 'v') + '.offer_id=?', filters.offer_id);
    if (filters.signal)
      add(
        "(',' || " +
          (clicked ? 'c.risk_flags' : 'r.signals') +
          " || ',') LIKE ?",
        '%,' + filters.signal + ',%'
      );
    if (filters.min_score !== undefined && !clicked)
      add('r.risk_score >= ?', filters.min_score);
    if (filters.q)
      add(
        clicked
          ? 'c.id=?'
          : '(v.id=? OR v.click_id=? OR v.external_event_id=?)',
        filters.q
      );
    const time = clicked ? 'c.clicked_at' : 'r.created_at';
    if (filters.from)
      add(time + ' >= ?', new Date(filters.from + 'T00:00:00Z'));
    if (filters.to)
      add(
        time + ' < ?',
        new Date(new Date(filters.to + 'T00:00:00Z').getTime() + 86400000)
      );
    const joins = clicked
      ? 'FROM clicks c JOIN publishers p ON p.id=c.publisher_id AND p.organization_id=c.organization_id JOIN offers o ON o.id=c.offer_id AND o.organization_id=c.organization_id'
      : 'FROM traffic_reviews r JOIN conversions v ON v.id=r.conversion_id AND v.organization_id=r.organization_id JOIN publishers p ON p.id=v.publisher_id AND p.organization_id=v.organization_id JOIN offers o ON o.id=v.offer_id AND o.organization_id=v.organization_id';
    const counts = clicked
      ? await this.db.query(
          'SELECT state,count(*)::int AS total FROM traffic_reviews WHERE organization_id=$1 GROUP BY state',
          [actor.organizationId]
        )
      : await this.db.query(
          'SELECT r.state,count(*)::int AS total ' +
            joins +
            ' WHERE ' +
            where.join(' AND ') +
            ' GROUP BY r.state',
          params
        );
    if (!clicked) add('r.state=?', state);
    const csv = filters.format === 'csv';
    params.push(csv ? 10001 : 26, csv ? 0 : offset);
    const projection = clicked
      ? 'c.id AS click_id,c.risk_flags AS signals,c.clicked_at AS created_at,p.name AS publisher,o.name AS offer'
      : 'r.*,v.click_id,v.external_event_id,v.verification_state,v.event_type,v.publisher_payout,p.name AS publisher,o.name AS offer';
    const rows = (
      await this.db.query(
        'SELECT ' +
          projection +
          ' ' +
          joins +
          ' WHERE ' +
          where.join(' AND ') +
          ' ORDER BY ' +
          time +
          ' DESC,' +
          (clicked ? 'c.id' : 'r.conversion_id') +
          ' LIMIT $' +
          (params.length - 1) +
          ' OFFSET $' +
          params.length,
        params
      )
    ).rows;
    if (csv && rows.length > 10000)
      throw new AppError(
        'export_too_large',
        'validation',
        'Narrow filters to export up to 10,000 reviews.',
        413
      );
    return {
      counts: Object.fromEntries(counts.rows.map((r) => [r.state, r.total])),
      items: rows.slice(0, csv ? 10000 : 25),
      more: !csv && rows.length > 25,
    };
  }
  async decide(
    actor: OrganizationActor,
    id: string,
    state: 'released' | 'excluded',
    note: string
  ) {
    await this.decideMany(actor, [id], state, note);
    return { conversion_id: id, state };
  }
  async decideMany(
    actor: OrganizationActor,
    ids: string[],
    state: 'released' | 'excluded',
    note: string
  ) {
    if (!['owner', 'admin'].includes(actor.membership.role)) throw forbidden();
    return this.db.withTransaction(async (db) => {
      const entities = (
        await db.query(
          'SELECT id,advertiser_id FROM conversions WHERE organization_id=$1 AND id IN (' +
            ids.map((_, i) => '$' + (i + 2)).join(',') +
            ')',
          [actor.organizationId, ...ids]
        )
      ).rows;
      if (entities.length !== ids.length)
        throw new AppError(
          'review_unavailable',
          'conflict',
          'One or more pending reviews are unavailable.',
          409
        );
      for (const advertiser of [
        ...new Set(entities.map((r) => String(r.advertiser_id))),
      ].sort())
        await db.query('SELECT id FROM advertisers WHERE id=$1 FOR UPDATE', [
          advertiser,
        ]);
      const conversions: ConversionRecord[] = [];
      for (const id of [...ids].sort()) {
        const conversion = (
          await db.query<ConversionRecord>(
            'SELECT * FROM conversions WHERE organization_id=$1 AND id=$2 FOR UPDATE',
            [actor.organizationId, id]
          )
        ).rows[0];
        const review = (
          await db.query(
            'SELECT state FROM traffic_reviews WHERE organization_id=$1 AND conversion_id=$2 FOR UPDATE',
            [actor.organizationId, id]
          )
        ).rows[0];
        if (
          !review ||
          review.state !== 'pending' ||
          conversion.status !== 'finalized'
        )
          throw new AppError(
            'review_unavailable',
            'conflict',
            'One or more pending reviews are unavailable. Refresh the queue.',
            409
          );
        if (
          (
            await db.query(
              'SELECT id FROM payouts WHERE organization_id=$1 AND conversion_id=$2',
              [actor.organizationId, id]
            )
          ).rows.length
        )
          throw new AppError(
            'review_payout_locked',
            'conflict',
            'A conversion is reserved in a payout batch.',
            409
          );
        conversions.push(conversion);
      }
      for (const conversion of conversions) {
        const id = conversion.id;
        await db.query(
          'UPDATE traffic_reviews SET state=$1,reviewer_id=$2,reviewed_at=NOW(),note=$3 WHERE organization_id=$4 AND conversion_id=$5',
          [state, actor.user.id, note, actor.organizationId, id]
        );
        await db.query(
          "UPDATE publisher_callbacks SET state=$1,next_attempt=NOW() WHERE organization_id=$2 AND conversion_id=$3 AND state='held'",
          [
            state === 'released' ? 'pending' : 'cancelled',
            actor.organizationId,
            id,
          ]
        );
        if (state === 'released') await enqueueCallback(db, conversion);
        else
          await db.query(
            "UPDATE publisher_callbacks SET state='cancelled' WHERE organization_id=$1 AND conversion_id=$2 AND state IN ('pending','failed','held','sending')",
            [actor.organizationId, id]
          );
        await db.query(
          "INSERT INTO audit_logs(id,organization_id,actor_user_id,actor_membership_id,action,entity_type,entity_id,details) VALUES ($1,$2,$3,$4,'traffic_review','conversion',$5,$6)",
          [
            createPublicId('aud'),
            actor.organizationId,
            actor.user.id,
            actor.membership.id,
            id,
            JSON.stringify({
              before: { state: 'pending' },
              after: { state },
              metadata: { note, bulk_count: ids.length },
            }),
          ]
        );
      }
      return { conversion_ids: ids, state };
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
