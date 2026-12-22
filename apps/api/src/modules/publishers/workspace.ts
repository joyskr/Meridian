import { CampaignEngine } from '../campaigns/engine.js';
import type { Database } from '../../platform/database/database.js';
import { AppError } from '../../platform/http/shared-error.js';

export type PublisherIdentity = {
  publisher_id: string;
  conversions: boolean;
  earnings: boolean;
  payments: boolean;
  manage_postbacks: boolean;
  retry_postbacks: boolean;
  reports: boolean;
  export_reports: boolean;
};
const cents = (value: string | number) => Math.round(Number(value) * 100);
const money = (value: number) => (value / 100).toFixed(2);
const day = (value: Date | string) =>
  new Date(value).toISOString().slice(0, 10);
export class PublisherWorkspace {
  constructor(private db: Database) {}
  async dashboard(user: PublisherIdentity, days: number) {
    const end = new Date(),
      start = new Date(end);
    start.setUTCHours(0, 0, 0, 0);
    start.setUTCDate(start.getUTCDate() - days + 1);
    const params = [user.publisher_id, start, end];
    const clicks = (
      await this.db.query(
        `SELECT CAST(timezone('UTC',c.clicked_at) AS date) AS date,count(*)::int AS clicks
 FROM clicks c JOIN publishers p ON p.id=c.publisher_id AND p.organization_id=c.organization_id WHERE c.publisher_id=$1 AND c.clicked_at >= $2 AND c.clicked_at <= $3 GROUP BY CAST(timezone('UTC',c.clicked_at) AS date)`,
        params
      )
    ).rows;
    const conversions = user.conversions
      ? (
          await this.db.query(
            `SELECT CAST(timezone('UTC',v.finalized_at) AS date) AS date,count(*)::int AS conversions,sum(v.publisher_payout) AS earnings
 FROM publisher_approved_conversions_v3 v JOIN publishers p ON p.id=v.publisher_id AND p.organization_id=v.organization_id WHERE v.publisher_id=$1 AND v.finalized_at >= $2 AND v.finalized_at <= $3 GROUP BY CAST(timezone('UTC',v.finalized_at) AS date)`,
            params
          )
        ).rows
      : [];
    const trend = Array.from({ length: days }, (_, index) => {
      const date = new Date(start);
      date.setUTCDate(date.getUTCDate() + index);
      const key = day(date),
        click = clicks.find((r) => day(r.date) === key),
        conversion = conversions.find((r) => day(r.date) === key);
      return {
        date: key,
        clicks: Number(click?.clicks ?? 0),
        ...(user.conversions
          ? { conversions: Number(conversion?.conversions ?? 0) }
          : {}),
        ...(user.conversions && user.earnings
          ? { earnings: money(cents(conversion?.earnings ?? 0)) }
          : {}),
      };
    });
    const totalClicks = trend.reduce((n, r) => n + r.clicks, 0),
      totalConversions = conversions.reduce(
        (n, r) => n + Number(r.conversions),
        0
      ),
      earned = conversions.reduce((n, r) => n + cents(r.earnings ?? 0), 0);
    const offers = user.conversions
      ? (
          await this.db.query(
            `SELECT o.id,o.name,count(*)::int AS conversions,sum(v.publisher_payout) AS earnings FROM publisher_approved_conversions_v3 v JOIN offers o ON o.id=v.offer_id AND o.organization_id=v.organization_id WHERE v.publisher_id=$1 AND v.finalized_at >= $2 AND v.finalized_at <= $3 GROUP BY o.id,o.name ORDER BY count(*) DESC,o.id LIMIT 5`,
            params
          )
        ).rows
      : [];
    return {
      from: start.toISOString(),
      to: end.toISOString(),
      days,
      metrics: {
        clicks: totalClicks,
        ...(user.conversions
          ? {
              conversions: totalConversions,
              conversion_rate: totalClicks
                ? Number(((totalConversions / totalClicks) * 100).toFixed(2))
                : 0,
            }
          : {}),
        ...(user.conversions && user.earnings
          ? {
              earnings: money(earned),
              epc: totalClicks
                ? (earned / 100 / totalClicks).toFixed(4)
                : '0.0000',
            }
          : {}),
      },
      trend,
      top_offers: offers.map((r) => ({
        id: r.id,
        name: r.name,
        conversions: Number(r.conversions),
        ...(user.earnings ? { earnings: money(cents(r.earnings ?? 0)) } : {}),
      })),
    };
  }
  async offers(user: PublisherIdentity, page: number, q: string, id?: string) {
    const params: unknown[] = [user.publisher_id];
    let filter = '';
    if (id) {
      params.push(id);
      filter = ' AND a.id=$2';
    } else if (q) {
      params.push('%' + q.replace(/[\\%_]/g, (m) => '\\' + m) + '%');
      filter = ' AND o.name ILIKE $2';
    }
    const offset = id ? '' : ` LIMIT 26 OFFSET $${params.push(page * 25)}`;
    const rows = (
      await this.db.query(
        `SELECT a.id,a.offer_id,a.status AS assignment_status,a.tracking_token,a.redirect_url,
 o.name,o.description,o.terms,o.traffic_restrictions,o.start_at,o.end_at,o.status AS offer_status,d.status AS advertiser_status
 FROM offer_assignments a JOIN publishers p ON p.id=a.publisher_id AND p.organization_id=a.organization_id
 JOIN offers o ON o.id=a.offer_id AND o.organization_id=a.organization_id
 JOIN advertisers d ON d.id=o.advertiser_id AND d.organization_id=o.organization_id
 WHERE a.publisher_id=$1${filter} ORDER BY o.name,a.id${offset}`,
        params
      )
    ).rows;
    if (id && !rows.length)
      throw new AppError('not_found', 'not_found', 'Campaign not found', 404);
    const items = await Promise.all(
      rows.slice(0, id ? 1 : 25).map(async (row) => {
        const gate = await new CampaignEngine(this.db).traffic(row.id);
        const available =
          row.assignment_status === 'active' &&
          row.offer_status === 'active' &&
          row.advertiser_status === 'active' &&
          !!row.redirect_url &&
          !gate.reason;
        const events = (
          await this.db.query(
            `SELECT e.event_code,e.event_name,e.advertiser_payout,x.publisher_payout_amount,t.payout_percent
 FROM offer_event_definitions e JOIN offers o ON o.id=e.offer_id JOIN publishers p ON p.organization_id=o.organization_id
 JOIN organization_publisher_tier_settings t ON t.organization_id=p.organization_id AND t.tier=p.publisher_tier
 LEFT JOIN offer_assignment_payout_overrides x ON x.offer_assignment_id=$3 AND x.organization_id=o.organization_id AND x.event_code=e.event_code
 WHERE e.offer_id=$1 AND p.id=$2 ORDER BY e.event_code`,
            [row.offer_id, user.publisher_id, row.id]
          )
        ).rows;
        return {
          id: row.id,
          offer_id: row.offer_id,
          name: row.name,
          assignment_status: row.assignment_status,
          offer_status: row.offer_status,
          available,
          ...(available ? { tracking_path: '/t/' + row.tracking_token } : {}),
          ...(id
            ? {
                description: row.description,
                terms: row.terms,
                traffic_restrictions: row.traffic_restrictions,
                targeting: {
                  countries: gate.row.policy.countries,
                  devices: gate.row.policy.devices,
                  operating_systems: gate.row.policy.operating_systems,
                  allowed_sources: gate.row.policy.allowed_sources,
                  blocked_sources: gate.row.policy.blocked_sources,
                },
                attribution_hours: gate.row.policy.attribution_hours,
                start_at: row.start_at,
                end_at: row.end_at,
              }
            : {}),
          events: events.map((e) => ({
            code: e.event_code,
            name: e.event_name,
            ...(user.earnings
              ? {
                  payout:
                    e.publisher_payout_amount != null
                      ? money(cents(e.publisher_payout_amount))
                      : money(
                          Math.round(
                            (cents(e.advertiser_payout) *
                              Number(e.payout_percent)) /
                              100
                          )
                        ),
                }
              : {}),
          })),
        };
      })
    );
    return id
      ? { campaign: items[0] }
      : { campaigns: items, more: rows.length > 25 };
  }
}
