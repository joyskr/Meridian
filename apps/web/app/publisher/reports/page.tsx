'use client';
import { useState, type FormEvent } from 'react';
import { Download } from 'lucide-react';
import {
  Workspace,
  usePublisherData,
  LoadState,
  Refresh,
  type Identity,
} from '../Workspace';
import { getApiBaseUrl, getErrorMessage } from '../../../lib/api';

const attribution = [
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
];
type Report = {
  columns: string[];
  rows: Record<string, string | number | null>[];
  summary: Record<string, string | number>;
  more: boolean;
  from: string;
  to: string;
};
const today = new Date(),
  initialFrom = new Date(today.getTime() - 29 * 86400000)
    .toISOString()
    .slice(0, 10);
const initial = {
  from: initialFrom,
  to: today.toISOString().slice(0, 10),
  type: 'performance',
  group_by: 'date',
  offer_id: '',
  attribution: 'sub1',
  value: '',
};
export default function Reports() {
  return (
    <Workspace>
      {(user) =>
        user.reports ? (
          <ReportsPanel user={user} />
        ) : (
          <article>
            <h2>Reports</h2>
            <p>Your agency has disabled reports.</p>
          </article>
        )
      }
    </Workspace>
  );
}
function OfferPicker({
  value,
  change,
}: {
  value: string;
  change: (v: string) => void;
}) {
  const [search, setSearch] = useState('');
  const { data, error } = usePublisherData<{
    campaigns: { offer_id: string; name: string }[];
  }>('/publisher/offers?q=' + encodeURIComponent(search));
  const options = new Map(data?.campaigns.map((c) => [c.offer_id, c.name]));
  return (
    <div className="pubOfferFilter">
      <label>
        Find offer
        <input
          maxLength={120}
          value={search}
          placeholder="Type an offer name"
          onChange={(e) => setSearch(e.target.value)}
        />
      </label>
      <label>
        Offer
        <select
          aria-label="Offer"
          value={value}
          onChange={(e) => change(e.target.value)}
        >
          <option value="">All assigned offers</option>
          {value && !options.has(value) && (
            <option value={value}>Selected offer</option>
          )}
          {[...options].map(([id, name]) => (
            <option value={id} key={id}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <small>
        {error || 'Up to 25 matches. Narrow the search to find more offers.'}
      </small>
    </div>
  );
}
function ReportsPanel({ user }: { user: Identity }) {
  const [draft, setDraft] = useState(initial),
    [filters, setFilters] = useState(initial),
    [page, setPage] = useState(0),
    [exporting, setExporting] = useState(false),
    [exportError, setExportError] = useState('');
  const params = new URLSearchParams({
    from: filters.from,
    to: filters.to,
    type: filters.type,
    group_by: filters.group_by,
  });
  if (filters.offer_id) params.set('offer_id', filters.offer_id);
  if (filters.value) params.set(filters.attribution, filters.value);
  const path = '/publisher/reports?' + params.toString();
  const { data, error, reload } = usePublisherData<Report>(
    path + '&page=' + page
  );
  function apply(e: FormEvent) {
    e.preventDefault();
    setPage(0);
    setFilters({ ...draft });
    setExportError('');
  }
  async function download() {
    setExporting(true);
    setExportError('');
    try {
      const response = await fetch(getApiBaseUrl() + path + '&format=csv', {
        credentials: 'include',
        cache: 'no-store',
      });
      if (!response.ok) {
        const error = await response.json();
        throw new Error(error?.error?.message ?? 'Download failed');
      }
      const blob = await response.blob(),
        url = URL.createObjectURL(blob),
        link = document.createElement('a');
      link.href = url;
      link.download = 'publisher-' + filters.type + '.csv';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      setExportError(getErrorMessage(e));
    } finally {
      setExporting(false);
    }
  }
  const title = (key: string) =>
    ({
      label:
        filters.group_by === 'date'
          ? 'Date'
          : filters.group_by === 'offer'
            ? 'Offer'
            : filters.group_by,
      earnings: 'Earnings (USD)',
      epc: 'EPC (USD)',
      payout: 'Payout (USD)',
      conversion_rate: 'Conversion rate (%)',
      timestamp: 'Time (UTC)',
    })[key] ?? key.replaceAll('_', ' ');
  return (
    <>
      <div className="pubTop">
        <div>
          <h2>Reports</h2>
          <p>
            Compare traffic and approved performance across offers and
            placements.
          </p>
        </div>
        <div className="pubControls">
          <Refresh reload={reload} />
          {user.export_reports && (
            <button disabled={exporting || !data} onClick={download}>
              <Download size={16} />
              {exporting ? 'Preparing…' : 'Download CSV'}
            </button>
          )}
        </div>
      </div>
      <article>
        <form className="pubReportFilters" onSubmit={apply}>
          <label>
            From (UTC)
            <input
              type="date"
              required
              value={draft.from}
              onChange={(e) => setDraft({ ...draft, from: e.target.value })}
            />
          </label>
          <label>
            To (UTC)
            <input
              type="date"
              required
              value={draft.to}
              onChange={(e) => setDraft({ ...draft, to: e.target.value })}
            />
          </label>
          <label>
            Report type
            <select
              aria-label="Report type"
              value={draft.type}
              onChange={(e) => setDraft({ ...draft, type: e.target.value })}
            >
              <option value="performance">Performance</option>
              <option value="clicks">Click details</option>
              {user.conversions && (
                <option value="conversions">Approved conversions</option>
              )}
            </select>
          </label>
          {draft.type === 'performance' && (
            <label>
              Group by
              <select
                aria-label="Group by"
                value={draft.group_by}
                onChange={(e) =>
                  setDraft({ ...draft, group_by: e.target.value })
                }
              >
                {['date', 'offer', ...attribution].map((k) => (
                  <option key={k} value={k}>
                    {k.replaceAll('_', ' ')}
                  </option>
                ))}
              </select>
            </label>
          )}
          <OfferPicker
            value={draft.offer_id}
            change={(v) => setDraft({ ...draft, offer_id: v })}
          />
          <label>
            Attribution field
            <select
              aria-label="Attribution field"
              value={draft.attribution}
              onChange={(e) =>
                setDraft({ ...draft, attribution: e.target.value })
              }
            >
              {attribution.map((k) => (
                <option key={k}>{k}</option>
              ))}
            </select>
          </label>
          <label>
            Exact attribution value
            <input
              value={draft.value}
              maxLength={255}
              placeholder="All values"
              onChange={(e) => setDraft({ ...draft, value: e.target.value })}
            />
          </label>
          <button>Apply filters</button>
          <small>
            Choose up to 366 days. Exports include up to 10,000 filtered rows.
          </small>
        </form>
      </article>
      {exportError && <p role="alert">{exportError}</p>}
      {!data ? (
        <LoadState error={error} reload={reload} />
      ) : (
        <>
          <div className="pubStats pubReportSummary">
            {Object.entries(data.summary).map(([key, value]) => (
              <div key={key}>
                <span>{title(key)}</span>
                <strong>{value}</strong>
              </div>
            ))}
          </div>
          <article>
            <div className="pubTop">
              <h2>
                {filters.type === 'performance'
                  ? 'Performance'
                  : filters.type === 'clicks'
                    ? 'Click details'
                    : 'Approved conversions'}
              </h2>
              <small>
                {data.from} – {data.to} · UTC
              </small>
            </div>
            <p>
              Summary totals cover every matching row. Clicks include repeat
              visits.
            </p>
            {!data.rows.length ? (
              <p>No matching activity. Try a different date range or filter.</p>
            ) : (
              <div
                className="pubTableWrap"
                tabIndex={0}
                role="region"
                aria-label="Report rows"
              >
                <table>
                  <thead>
                    <tr>
                      {data.columns
                        .filter((c) => c !== 'bucket')
                        .map((c) => (
                          <th key={c}>{title(c)}</th>
                        ))}
                    </tr>
                  </thead>
                  <tbody>
                    {data.rows.map((row, i) => (
                      <tr key={i}>
                        {data.columns
                          .filter((c) => c !== 'bucket')
                          .map((c) => (
                            <td key={c}>
                              {row[c] == null || row[c] === ''
                                ? '—'
                                : String(row[c])}
                            </td>
                          ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {(page > 0 || data.more) && (
              <footer>
                <button disabled={!page} onClick={() => setPage(page - 1)}>
                  Previous
                </button>
                Page {page + 1}
                <button disabled={!data.more} onClick={() => setPage(page + 1)}>
                  Next
                </button>
              </footer>
            )}
          </article>
        </>
      )}
    </>
  );
}
