import { z } from 'zod';
import type { Database } from '../../platform/database/database.js';
import { AppError } from '../../platform/http/shared-error.js';
import type { PublisherIdentity } from './workspace.js';
import { attributionKeys } from '../tracking/templates.js';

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
export const reportQuery = z.object({
  type: z.enum(['performance', 'clicks', 'conversions']).default('performance'),
  group_by: z
    .enum([
      'date',
      'offer',
      'sub1',
      'sub2',
      'sub3',
      'sub4',
      'sub5',
      'utm_source',
      'utm_medium',
      'utm_campaign',
      'utm_content',
      'utm_term',
      'device',
      'operating_system',
      'browser',
      'country',
    ])
    .default('date'),
  from: date.optional(),
  to: date.optional(),
  offer_id: z.string().min(1).max(128).optional(),
  sub1: z.string().max(255).optional(),
  sub2: z.string().max(255).optional(),
  sub3: z.string().max(255).optional(),
  sub4: z.string().max(255).optional(),
  sub5: z.string().max(255).optional(),
  utm_source: z.string().max(255).optional(),
  utm_medium: z.string().max(255).optional(),
  utm_campaign: z.string().max(255).optional(),
  utm_content: z.string().max(255).optional(),
  utm_term: z.string().max(255).optional(),
  device: z.enum(['desktop', 'mobile', 'tablet', 'unknown']).optional(),
  operating_system: z
    .enum(['android', 'ios', 'windows', 'macos', 'linux', 'unknown'])
    .optional(),
  browser: z
    .enum(['chrome', 'edge', 'firefox', 'safari', 'opera', 'unknown'])
    .optional(),
  country: z
    .string()
    .regex(/^[A-Z]{2}$/)
    .optional(),
  page: z.coerce.number().int().min(0).max(10000000).default(0),
  format: z.enum(['json', 'csv']).default('json'),
});
type Filters = z.infer<typeof reportQuery>;
const denied = (message: string) =>
  new AppError('reports_forbidden', 'authorization', message, 403);
export class PublisherReports {
  constructor(private db: Database) {}
  async read(user: PublisherIdentity, q: Filters) {
    if (!user.reports) throw denied('Your agency has disabled reports');
    if (q.format === 'csv' && !user.export_reports)
      throw denied('Your agency has disabled report downloads');
    if (q.type === 'conversions' && !user.conversions)
      throw denied('Your agency has disabled conversion access');
    const today = new Date();
    today.setUTCHours(0, 0, 0, 0);
    const from = q.from
        ? new Date(q.from + 'T00:00:00Z')
        : new Date(today.getTime() - 29 * 86400000),
      to = q.to ? new Date(q.to + 'T00:00:00Z') : today;
    const end = new Date(to.getTime() + 86400000);
    if (end <= from || end.getTime() - from.getTime() > 366 * 86400000)
      throw new AppError(
        'invalid_report_range',
        'validation',
        'Choose an inclusive date range of up to 366 days',
        400
      );
    if (
      q.offer_id &&
      !(
        await this.db.query(
          'SELECT id FROM offer_assignments WHERE publisher_id=$1 AND offer_id=$2 LIMIT 1',
          [user.publisher_id, q.offer_id]
        )
      ).rows.length
    )
      throw new AppError('not_found', 'not_found', 'Offer not found', 404);
    const params: unknown[] = [user.publisher_id, from, end];
    let filter = '';
    if (q.offer_id) {
      params.push(q.offer_id);
      filter += ' AND c.offer_id=$' + params.length;
    }
    for (const key of attributionKeys) {
      const value = q[key as keyof Filters];
      if (value !== undefined) {
        params.push(value);
        filter += ' AND c.attribution_' + key + '=$' + params.length;
      }
    }
    for (const key of [
      'device',
      'operating_system',
      'browser',
      'country',
    ] as const) {
      if (q[key] !== undefined) {
        params.push(q[key]);
        filter += ' AND c.' + key + '=$' + params.length;
      }
    }
    const scope = `FROM clicks c JOIN publishers p ON p.id=c.publisher_id AND p.organization_id=c.organization_id JOIN offers o ON o.id=c.offer_id AND o.organization_id=c.organization_id`;
    const clickWhere = `c.publisher_id=$1 AND c.clicked_at >= $2 AND c.clicked_at < $3${filter}`;
    const conversionScope = `${scope} JOIN publisher_approved_conversions_v2 v ON v.click_id=c.id AND v.publisher_id=c.publisher_id AND v.organization_id=c.organization_id`;
    const conversionWhere = `c.publisher_id=$1 AND v.finalized_at >= $2 AND v.finalized_at < $3${filter}`;
    const key = (time: string) =>
      q.group_by === 'date'
        ? `CAST(timezone('UTC',${time}) AS date)`
        : q.group_by === 'offer'
          ? 'o.id'
          : ['device', 'operating_system', 'browser', 'country'].includes(
                q.group_by
              )
            ? `COALESCE(c.${q.group_by},'')`
            : `COALESCE(c.attribution_${q.group_by},'')`;
    const label = (time: string) =>
      q.group_by === 'offer' ? 'o.name' : key(time);
    const source = `SELECT ${key('c.clicked_at')} AS bucket,${label('c.clicked_at')} AS label,1 AS clicks,0 AS conversions,0 AS earnings ${scope} WHERE ${clickWhere}
 ${user.conversions ? `UNION ALL SELECT ${key('v.finalized_at')},${label('v.finalized_at')},0,1,${user.earnings ? 'v.publisher_payout' : '0'} ${conversionScope} WHERE ${conversionWhere}` : ''}`;
    const grouped = `SELECT bucket,label,sum(clicks) AS clicks,sum(conversions) AS conversions,sum(earnings) AS earnings FROM (${source}) activity GROUP BY bucket,label`;
    const summary = (
      await this.db.query(
        `SELECT sum(clicks) AS clicks,sum(conversions) AS conversions,sum(earnings) AS earnings FROM (${source}) activity`,
        params
      )
    ).rows[0];
    const metrics = (r: Record<string, unknown>) => {
      const clicks = Number(r.clicks ?? 0),
        conversions = Number(r.conversions ?? 0),
        earnings = Number(r.earnings ?? 0);
      return {
        clicks,
        ...(user.conversions
          ? {
              conversions,
              conversion_rate: clicks
                ? Number(((conversions / clicks) * 100).toFixed(2))
                : 0,
            }
          : {}),
        ...(user.conversions && user.earnings
          ? {
              earnings: earnings.toFixed(2),
              epc: clicks ? (earnings / clicks).toFixed(4) : '0.0000',
            }
          : {}),
      };
    };
    const columns =
      q.type === 'performance'
        ? [
            'bucket',
            'label',
            'clicks',
            ...(user.conversions ? ['conversions', 'conversion_rate'] : []),
            ...(user.conversions && user.earnings ? ['earnings', 'epc'] : []),
          ]
        : [
            q.type === 'clicks' ? 'click_id' : 'conversion_id',
            'offer',
            'event_type',
            'timestamp',
            ...attributionKeys,
            'device',
            'operating_system',
            'browser',
            'country',
            ...(q.type === 'conversions' && user.earnings ? ['payout'] : []),
          ].filter((k) => q.type !== 'clicks' || k !== 'event_type');
    const raw =
      q.type === 'performance'
        ? `${grouped} ORDER BY bucket,label`
        : q.type === 'clicks'
          ? `SELECT c.id AS click_id,o.name AS offer,c.clicked_at AS timestamp,c.device,c.operating_system,c.browser,c.country,${attributionKeys.map((k) => 'c.attribution_' + k + ' AS ' + k).join(',')} ${scope} WHERE ${clickWhere} ORDER BY c.clicked_at DESC,c.id`
          : `SELECT v.id AS conversion_id,o.name AS offer,v.event_type,v.finalized_at AS timestamp,c.device,c.operating_system,c.browser,c.country,${attributionKeys.map((k) => 'c.attribution_' + k + ' AS ' + k).join(',')}${user.earnings ? ',v.publisher_payout AS payout' : ''} ${conversionScope} WHERE ${conversionWhere} ORDER BY v.finalized_at DESC,v.id`;
    const csv = q.format === 'csv';
    params.push(csv ? 10001 : 26, csv ? 0 : q.page * 25);
    const result = (
      await this.db.query(
        raw + ` LIMIT $${params.length - 1} OFFSET $${params.length}`,
        params
      )
    ).rows;
    if (csv && result.length > 10000)
      throw new AppError(
        'report_too_large',
        'validation',
        'This export exceeds 10,000 rows. Narrow the filters and try again.',
        413
      );
    const rows = result.slice(0, csv ? 10000 : 25).map((r) => {
      if (q.type === 'performance')
        return {
          bucket:
            q.group_by === 'date'
              ? new Date(r.bucket).toISOString().slice(0, 10)
              : r.bucket,
          label:
            q.group_by === 'date'
              ? new Date(r.label).toISOString().slice(0, 10)
              : r.label,
          ...metrics(r),
        };
      const row: Record<string, string | null> = {};
      for (const column of columns)
        row[column] =
          column === 'timestamp'
            ? new Date(r[column]).toISOString()
            : column === 'payout'
              ? Number(r[column]).toFixed(2)
              : (r[column] ?? null);
      return row;
    });
    return {
      from: from.toISOString().slice(0, 10),
      to: to.toISOString().slice(0, 10),
      type: q.type,
      group_by: q.group_by,
      columns,
      rows,
      more: !csv && result.length > 25,
      summary: metrics(summary),
    };
  }
}
export function reportCsv(
  columns: string[],
  rows: Record<string, unknown>[],
  numericColumns: string[] = []
) {
  const cell = (value: unknown, numeric = false) => {
    let s = value == null ? '' : String(value);
    if (
      /^[\s]*[=+\-@]|^[\t\r\n]/.test(s) &&
      !(numeric && /^-?\d+(?:\.\d+)?$/.test(s))
    )
      s = "'" + s;
    return '"' + s.replace(/"/g, '""') + '"';
  };
  return (
    '\uFEFF' +
    [
      columns.map((c) => cell(c)).join(','),
      ...rows.map((r) =>
        columns.map((c) => cell(r[c], numericColumns.includes(c))).join(',')
      ),
    ].join('\r\n')
  );
}
