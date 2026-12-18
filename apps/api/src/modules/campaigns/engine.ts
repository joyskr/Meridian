import { z } from 'zod';
import ipaddr from 'ipaddr.js';
import type { Queryable } from '../../platform/database/database.js';
import type { RuntimeConfig } from '../../platform/config/env.js';
import { minor } from '../publishers/finance.js';
import type {
  ConversionClickLookupRecord,
  ConversionRecord,
} from '../conversions/conversion-types.js';

const money = z
  .string()
  .regex(/^\d{1,10}(\.\d{1,2})?$/)
  .nullable()
  .default(null);
const cap = z.number().int().min(0).max(2147483647).nullable().default(null);
const instant = z.string().datetime({ offset: true }).nullable().default(null);
const list = z.array(z.string().trim().min(1).max(80)).max(100).default([]);
export const offerControls = z.object({
  attribution_model: z
    .enum(['strict', 'first_click', 'last_click'])
    .default('strict'),
  attribution_hours: z
    .number()
    .int()
    .min(1)
    .max(87600)
    .nullable()
    .default(null),
  require_approval: z.boolean().default(false),
  fallback_url: z
    .string()
    .url()
    .max(2048)
    .refine((s) => {
      const u = new URL(s);
      return (
        u.protocol === 'https:' &&
        !u.username &&
        !u.password &&
        !/[\r\n\\{}]/.test(s)
      );
    }, 'Use a literal HTTPS URL without credentials or macros')
    .nullable()
    .default(null),
  expires_at: instant,
  countries: z
    .array(z.string().regex(/^[A-Z]{2}$/))
    .max(250)
    .default([]),
  devices: z
    .array(z.enum(['desktop', 'mobile', 'tablet', 'unknown']))
    .max(4)
    .default([]),
  operating_systems: z
    .array(z.enum(['android', 'ios', 'windows', 'macos', 'linux', 'unknown']))
    .max(6)
    .default([]),
  allowed_sources: list,
  blocked_sources: list,
  daily_budget: money,
  monthly_budget: money,
  overall_budget: money,
});
export const assignmentControls = z.object({
  daily_cap: cap,
  monthly_cap: cap,
  overall_cap: cap,
  expires_at: instant,
});
export function controlsObject(value: unknown) {
  return z
    .record(z.string(), z.unknown())
    .parse(typeof value === 'string' ? JSON.parse(value) : (value ?? {}));
}
export type Controls = z.infer<typeof offerControls>;
export type Traffic = {
  device: string;
  operating_system: string;
  country: string | null;
  browser: string;
  source: string | null;
};
export function classify(ua: string | null) {
  const value = (ua ?? '').toLowerCase();
  const operating_system = /android/.test(value)
    ? 'android'
    : /iphone|ipad|ipod/.test(value)
      ? 'ios'
      : /windows/.test(value)
        ? 'windows'
        : /macintosh|mac os/.test(value)
          ? 'macos'
          : /linux/.test(value)
            ? 'linux'
            : 'unknown';
  const device =
    /ipad|tablet/.test(value) ||
    (/android/.test(value) && !/mobile/.test(value))
      ? 'tablet'
      : /mobile|iphone|ipod/.test(value)
        ? 'mobile'
        : /windows|macintosh|x11|linux/.test(value)
          ? 'desktop'
          : 'unknown';
  const browser = /edg\//.test(value)
    ? 'edge'
    : /opr\/|opera/.test(value)
      ? 'opera'
      : /firefox|fxios/.test(value)
        ? 'firefox'
        : /chrome|crios/.test(value)
          ? 'chrome'
          : /safari/.test(value)
            ? 'safari'
            : 'unknown';
  return { device, operating_system, browser };
}
export function verifiedCountry(
  config: RuntimeConfig,
  peer: string | undefined,
  header: string | undefined
) {
  if (
    !config.trustedCountryHeader ||
    !peer ||
    !header ||
    !/^[A-Z]{2}$/.test(header.toUpperCase()) ||
    ['XX', 'ZZ'].includes(header?.toUpperCase() ?? '')
  )
    return null;
  try {
    const addr = ipaddr.process(peer);
    if (
      !config.trustedProxies.some((cidr) => {
        const [base, bits] = cidr.includes('/')
          ? ipaddr.parseCIDR(cidr)
          : ([
              ipaddr.process(cidr),
              ipaddr.process(cidr).kind() === 'ipv4' ? 32 : 128,
            ] as const);
        return addr.kind() === base.kind() && addr.match(base, bits);
      })
    )
      return null;
    return header.toUpperCase();
  } catch {
    return null;
  }
}
export type CapacityChange = {
  row: ConversionRecord & { approval_status: string };
  decision: 'approved' | 'rejected';
};
type Loaded = {
  id: string;
  organization_id: string;
  offer_id: string;
  publisher_id: string;
  advertiser_id: string;
  advertiser_monthly_budget: string | number | null;
  assignment_status: string;
  offer_status: string;
  publisher_status: string;
  advertiser_status: string;
  start_at: Date | null;
  end_at: Date | null;
  daily_cap: number | null;
  monthly_cap: number | null;
  overall_cap: number | null;
  controls: unknown;
  assignment_controls: unknown;
  policy: Controls;
  assignment: z.infer<typeof assignmentControls>;
};
export class CampaignEngine {
  constructor(private db: Queryable) {}
  async load(id: string, lock = false): Promise<Loaded> {
    const row = (
      await this.db.query<Omit<Loaded, 'policy' | 'assignment'>>(
        `SELECT a.id,a.organization_id,a.offer_id,a.publisher_id,a.controls AS assignment_controls,a.status AS assignment_status,o.status AS offer_status,p.status AS publisher_status,d.status AS advertiser_status,d.monthly_budget AS advertiser_monthly_budget,o.controls,o.start_at,o.end_at,o.daily_cap,o.monthly_cap,o.overall_cap,o.advertiser_id
 FROM offer_assignments a JOIN offers o ON o.id=a.offer_id AND o.organization_id=a.organization_id JOIN publishers p ON p.id=a.publisher_id AND p.organization_id=a.organization_id JOIN advertisers d ON d.id=o.advertiser_id AND d.organization_id=o.organization_id WHERE a.id=$1`,
        [id]
      )
    ).rows[0];
    if (!row) throw new Error('Missing campaign assignment');
    if (lock) {
      await this.db.query('SELECT id FROM advertisers WHERE id=$1 FOR UPDATE', [
        row.advertiser_id,
      ]);
      await this.db.query('SELECT id FROM offers WHERE id=$1 FOR UPDATE', [
        row.offer_id,
      ]);
      // Re-read settings after obtaining the same locks used by configuration writes.
      return this.load(id, false);
    }
    return {
      ...row,
      policy: offerControls.parse(controlsObject(row.controls)),
      assignment: assignmentControls.parse(
        controlsObject(row.assignment_controls)
      ),
    };
  }
  async capacity(
    row: Awaited<ReturnType<CampaignEngine['load']>>,
    time: Date,
    exclude: string,
    payout?: string,
    planned: CapacityChange[] = []
  ) {
    if (
      row.daily_cap === null &&
      row.monthly_cap === null &&
      row.overall_cap === null &&
      row.assignment.daily_cap === null &&
      row.assignment.monthly_cap === null &&
      row.assignment.overall_cap === null &&
      row.policy.daily_budget === null &&
      row.policy.monthly_budget === null &&
      row.policy.overall_budget === null &&
      row.advertiser_monthly_budget === null
    )
      return null;
    const day = new Date(time);
    day.setUTCHours(0, 0, 0, 0);
    const month = new Date(day);
    month.setUTCDate(1);
    const dayEnd = new Date(day.getTime() + 86400000);
    const monthEnd = new Date(month);
    monthEnd.setUTCMonth(monthEnd.getUTCMonth() + 1);
    const stats = (
      await this.db.query(
        `SELECT COUNT(*)::int AS total,
 SUM(CASE WHEN received_at >= $3 AND received_at < $5 THEN 1 ELSE 0 END)::int AS daily,
 SUM(CASE WHEN received_at >= $4 AND received_at < $6 THEN 1 ELSE 0 END)::int AS monthly,
 COALESCE(SUM(advertiser_payout),0) AS spend,
 COALESCE(SUM(CASE WHEN received_at >= $3 AND received_at < $5 THEN advertiser_payout ELSE 0 END),0) AS daily_spend,
 COALESCE(SUM(CASE WHEN received_at >= $4 AND received_at < $6 THEN advertiser_payout ELSE 0 END),0) AS monthly_spend
 FROM conversions WHERE offer_id=$1 AND status='finalized' AND approval_status<>'rejected' AND id<>$2`,
        [row.offer_id, exclude, day, month, dayEnd, monthEnd]
      )
    ).rows[0];
    const byAssignment = (
      await this.db.query(
        `SELECT COUNT(*)::int AS total,SUM(CASE WHEN received_at >= $3 AND received_at < $5 THEN 1 ELSE 0 END)::int AS daily,SUM(CASE WHEN received_at >= $4 AND received_at < $6 THEN 1 ELSE 0 END)::int AS monthly
 FROM conversions WHERE offer_assignment_id=$1 AND status='finalized' AND approval_status<>'rejected' AND id<>$2`,
        [row.id, exclude, day, month, dayEnd, monthEnd]
      )
    ).rows[0];
    // Validate the final state of a bulk decision before mutating any member.
    const delta = (
      scope: 'offer' | 'assignment' | 'advertiser',
      period: 'daily' | 'monthly' | 'overall'
    ) => {
      let count = 0,
        amount = 0n;
      for (const { row: conversion, decision } of planned) {
        if (conversion.id === exclude) continue;
        if (scope === 'offer' && conversion.offer_id !== row.offer_id) continue;
        if (scope === 'assignment' && conversion.offer_assignment_id !== row.id)
          continue;
        if (
          scope === 'advertiser' &&
          conversion.advertiser_id !== row.advertiser_id
        )
          continue;
        const received = new Date(conversion.received_at);
        if (period === 'daily' && (received < day || received >= dayEnd))
          continue;
        if (period === 'monthly' && (received < month || received >= monthEnd))
          continue;
        const direction =
          Number(decision !== 'rejected') -
          Number(conversion.approval_status !== 'rejected');
        count += direction;
        amount += BigInt(direction) * minor(conversion.advertiser_payout);
      }
      return { count, amount };
    };
    for (const period of ['daily', 'monthly', 'overall'] as const) {
      const offerDelta = delta('offer', period),
        assignmentDelta = delta('assignment', period);
      const field = period === 'overall' ? 'total' : period;
      if (
        row[(period + '_cap') as 'daily_cap' | 'monthly_cap' | 'overall_cap'] !=
          null &&
        Number(stats[field]) + offerDelta.count >=
          row[(period + '_cap') as 'daily_cap' | 'monthly_cap' | 'overall_cap']!
      )
        return 'offer_cap';
      if (
        row.assignment[
          (period + '_cap') as 'daily_cap' | 'monthly_cap' | 'overall_cap'
        ] != null &&
        Number(byAssignment[field]) + assignmentDelta.count >=
          row.assignment[
            (period + '_cap') as 'daily_cap' | 'monthly_cap' | 'overall_cap'
          ]!
      )
        return 'assignment_cap';
      const budget =
        row.policy[
          (period + '_budget') as
            | 'daily_budget'
            | 'monthly_budget'
            | 'overall_budget'
        ];
      const spent =
        minor(stats[period === 'overall' ? 'spend' : period + '_spend']) +
        offerDelta.amount;
      if (
        budget !== null &&
        (payout === undefined
          ? spent >= minor(budget)
          : spent + minor(payout) > minor(budget))
      )
        return 'offer_budget';
    }
    const advertiser = { monthly_budget: row.advertiser_monthly_budget };
    if (advertiser.monthly_budget !== null) {
      const spend = (
        await this.db.query(
          "SELECT COALESCE(SUM(advertiser_payout),0) AS amount FROM conversions WHERE advertiser_id=$1 AND status='finalized' AND approval_status<>'rejected' AND id<>$2 AND received_at >= $3 AND received_at < $4",
          [row.advertiser_id, exclude, month, monthEnd]
        )
      ).rows[0].amount;
      const projectedSpend =
        minor(spend) + delta('advertiser', 'monthly').amount;
      if (
        payout === undefined
          ? projectedSpend >= minor(advertiser.monthly_budget)
          : projectedSpend + minor(payout) > minor(advertiser.monthly_budget)
      )
        return 'advertiser_budget';
    }
    return null;
  }
  async traffic(id: string, context?: Traffic) {
    const row = await this.load(id),
      now = new Date();
    let reason: string | null = null;
    if (
      [
        row.assignment_status,
        row.offer_status,
        row.publisher_status,
        row.advertiser_status,
      ].some((s) => s !== 'active')
    )
      reason = 'inactive';
    else if (row.start_at && now < new Date(row.start_at))
      reason = 'not_started';
    else if (row.end_at && now >= new Date(row.end_at)) reason = 'ended';
    else if (
      (row.policy.expires_at && now >= new Date(row.policy.expires_at)) ||
      (row.assignment.expires_at && now >= new Date(row.assignment.expires_at))
    )
      reason = 'link_expired';
    if (!reason && context) {
      const p = row.policy;
      if (
        p.countries.length &&
        (!context.country || !p.countries.includes(context.country))
      )
        reason = 'country_target';
      else if (p.devices.length && !p.devices.includes(context.device as never))
        reason = 'device_target';
      else if (
        p.operating_systems.length &&
        !p.operating_systems.includes(context.operating_system as never)
      )
        reason = 'os_target';
      else if (
        p.allowed_sources.length &&
        !p.allowed_sources.includes(context.source ?? '')
      )
        reason = 'source_target';
      else if (p.blocked_sources.includes(context.source ?? ''))
        reason = 'blocked_source';
    }
    if (!reason) reason = await this.capacity(row, now, '');
    return { reason, fallback_url: row.policy.fallback_url, row };
  }
  async attribution(
    click: ConversionClickLookupRecord,
    record: ConversionRecord
  ) {
    const row = await this.load(click.offer_assignment_id);
    if (row.policy.attribution_hours !== null) {
      const selected = (
        await this.db.query('SELECT clicked_at FROM clicks WHERE id=$1', [
          click.id,
        ])
      ).rows[0];
      const timestamp = new Date(selected.clicked_at).getTime(),
        received = new Date(record.received_at).getTime(),
        event = record.occurred_at
          ? new Date(record.occurred_at).getTime()
          : received;
      if (
        timestamp > received ||
        received - timestamp > row.policy.attribution_hours * 3600000 ||
        event < timestamp ||
        event > received + 300000
      )
        return 'attribution_expired' as const;
    }
    return null;
  }
  async reserve(
    click: ConversionClickLookupRecord,
    record: ConversionRecord,
    payout: string,
    explicit: boolean
  ) {
    const row = await this.load(click.offer_assignment_id, true);
    const reason = await this.capacity(
      row,
      new Date(record.received_at),
      record.id,
      payout
    );
    if (reason) return reason;
    if (record.status !== 'finalized')
      await this.db.query(
        'UPDATE conversions SET approval_status=$2,attribution_method=$3,attribution_hours=$4 WHERE id=$1',
        [
          record.id,
          row.policy.require_approval ? 'pending' : 'approved',
          explicit ? 'explicit_click' : row.policy.attribution_model,
          row.policy.attribution_hours,
        ]
      );
    return null;
  }
  async select(
    advertiser: string,
    field: string,
    value: string,
    record: ConversionRecord
  ) {
    const offers = (
      await this.db.query(
        `SELECT offer_id FROM clicks WHERE advertiser_id=$1 AND ${field}=$2 GROUP BY offer_id LIMIT 2`,
        [advertiser, value]
      )
    ).rows;
    if (offers.length !== 1) return null;
    const offer = (
      await this.db.query('SELECT controls FROM offers WHERE id=$1', [
        offers[0].offer_id,
      ])
    ).rows[0];
    const policy = offerControls.parse(controlsObject(offer.controls));
    if (policy.attribution_model === 'strict') return null;
    const since = policy.attribution_hours
      ? new Date(
          new Date(record.received_at).getTime() -
            policy.attribution_hours * 3600000
        )
      : new Date(0);
    const rows = (
      await this.db.query<ConversionClickLookupRecord>(
        `SELECT id,organization_id,offer_assignment_id,offer_id,publisher_id,advertiser_id,attribution_sub1,attribution_sub2,attribution_sub3,attribution_sub4,attribution_sub5
 FROM clicks WHERE advertiser_id=$1 AND ${field}=$2 AND clicked_at >= $3 AND clicked_at <= $4 ORDER BY clicked_at ${policy.attribution_model === 'first_click' ? 'ASC' : 'DESC'},id ${policy.attribution_model === 'first_click' ? 'ASC' : 'DESC'} LIMIT 1`,
        [advertiser, value, since, record.received_at]
      )
    ).rows;
    return rows[0] ?? null;
  }
}
