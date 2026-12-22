'use client';
import { useState, useEffect } from 'react';
import { apiFetch, getApiBaseUrl, getErrorMessage } from '../../lib/api';
import './traffic.css';

type Evidence = {
  policy: {
    mode: string;
    hold_score: number;
    cvr_window_hours: number;
    max_conversions_per_click: number | null;
    min_latency_seconds: number;
    max_latency_hours: number | null;
  };
  policy_sources?: {
    agency_version: number;
    publisher?: { id: string; version: number };
    offer?: { id: string; version: number };
  };
  same_click_events: number | null;
  matched_rule_ids: string[];
  signals: { signal: string; weight: number }[];
};
type Review = {
  risk_score?: number | null;
  policy_version?: number | null;
  evidence?: Evidence | null;
  verification_state?: string;
  external_event_id?: string;
  conversion_id?: string;
  click_id: string;
  publisher: string;
  offer: string;
  signals: string;
  created_at: string;
  event_type?: string;
  publisher_payout?: string;
  latency_ms: number;
  converted: number;
  clicks: number;
  note?: string;
  reviewed_at?: string;
  reviewer_id?: string;
};
type Result = {
  counts: Record<string, number>;
  items: Review[];
  more: boolean;
};
const views = {
  pending: 'On hold',
  watch: 'Warnings',
  clicks: 'Flagged clicks',
  released: 'Released',
  excluded: 'Excluded',
};
const reasons: Record<string, string> = {
  automated_client: 'Bot or scripted client',
  ip_burst: 'IP click burst',
  late_conversion: 'Long click-to-conversion delay',
  repeated_click_conversion: 'Excess conversions for one click and event',
  blocked_ip: 'Blocked IP address',
  blocked_source: 'Blocked traffic source',
  before_click: 'Conversion before click',
  fast_conversion: 'Short click-to-conversion delay',
  high_conversion_rate: 'High conversion rate',
};
export function TrafficReview({ canDecide }: { canDecide: boolean }) {
  const initialFilters = {
    q: '',
    publisher_id: '',
    offer_id: '',
    signal: '',
    min_score: '',
    from: '',
    to: '',
  };
  const [draft, setDraft] = useState(initialFilters),
    [filters, setFilters] = useState(initialFilters),
    [selected, setSelected] = useState<string[]>([]),
    [bulkReason, setBulkReason] = useState('');
  const [options, setOptions] = useState<{
    publishers: { id: string; name: string }[];
    offers: { id: string; name: string }[];
  }>({ publishers: [], offers: [] });
  const query = new URLSearchParams(
    Object.fromEntries(Object.entries(filters).filter(([, value]) => value))
  ).toString();
  useEffect(() => {
    let live = true;
    Promise.all([
      apiFetch<{ publishers: { id: string; name: string }[] }>(
        '/publishers?status=all'
      ),
      apiFetch<{ offers: { id: string; name: string }[] }>(
        '/offers?status=all'
      ),
    ])
      .then(([p, o]) => {
        if (live) setOptions({ publishers: p.publishers, offers: o.offers });
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);
  const [view, setView] = useState('pending'),
    [page, setPage] = useState(0),
    [revision, setRevision] = useState(0);
  const [data, setData] = useState<Result>(),
    [error, setError] = useState(''),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState('');
  useEffect(() => {
    let current = true;
    setData(undefined);
    setSelected([]);
    setError('');
    apiFetch<Result>(
      '/traffic-reviews?state=' + view + '&offset=' + page * 25 + '&' + query
    )
      .then((d) => {
        if (current) {
          if (!d.items.length && page > 0) setPage(page - 1);
          else setData(d);
        }
      })
      .catch((e) => {
        if (current) setError(getErrorMessage(e));
      });
    return () => {
      current = false;
    };
  }, [page, revision, view, query]);
  async function decide(id: string, state: string, note: string) {
    if (
      !confirm(
        (state === 'released'
          ? 'Allow this conversion into a future payout batch?'
          : 'Exclude this conversion from all future payout batches?') +
          ' This decision is final.'
      )
    )
      return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await apiFetch('/traffic-reviews/' + id, {
        method: 'POST',
        body: JSON.stringify({ state, note }),
      });
      setMessage(
        state === 'released'
          ? 'Released for a future batch.'
          : 'Excluded from payouts.'
      );
      setRevision((r) => r + 1);
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  async function bulk(state: 'released' | 'excluded') {
    if (!bulkReason.trim()) {
      setError('Enter a bulk decision reason.');
      return;
    }
    if (
      !confirm(
        (state === 'released' ? 'Release ' : 'Exclude ') +
          selected.length +
          ' selected conversions? Decisions are final and advertiser verification still applies.'
      )
    )
      return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await apiFetch('/traffic-reviews/bulk', {
        method: 'POST',
        body: JSON.stringify({
          conversion_ids: selected,
          state,
          note: bulkReason,
        }),
      });
      setMessage('Bulk review decisions saved.');
      setRevision((v) => v + 1);
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  async function download() {
    setBusy(true);
    setError('');
    try {
      const response = await fetch(
        getApiBaseUrl() +
          '/traffic-reviews?state=' +
          view +
          '&' +
          query +
          '&format=csv',
        { credentials: 'include', cache: 'no-store' }
      );
      if (!response.ok) {
        const body = await response.json();
        throw new Error(body.error?.message ?? 'Export failed');
      }
      const url = URL.createObjectURL(await response.blob()),
        link = document.createElement('a');
      link.href = url;
      link.download = 'fraud-review-evidence.csv';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel traffic">
      <div className="trafficHead">
        <h2>Traffic review</h2>
        <button
          type="button"
          disabled={busy}
          onClick={() => setRevision((r) => r + 1)}
        >
          Refresh
        </button>
      </div>
      <div className="trafficTabs">
        {Object.entries(views).map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={view === value}
            disabled={busy}
            onClick={() => {
              setView(value);
              if (value === 'clicks') {
                setFilters((f) => ({ ...f, min_score: '' }));
                setDraft((f) => ({ ...f, min_score: '' }));
              }
              setPage(0);
              setMessage('');
            }}
          >
            {label} {value !== 'clicks' && data && (data.counts[value] ?? 0)}
          </button>
        ))}
      </div>
      <form
        className="reviewFilters"
        onSubmit={(e) => {
          e.preventDefault();
          setFilters({ ...draft });
          setPage(0);
        }}
      >
        <label>
          Review search
          <input
            className="text-input"
            value={draft.q}
            placeholder="Exact conversion, click or transaction ID"
            maxLength={160}
            onChange={(e) => setDraft({ ...draft, q: e.target.value })}
          />
        </label>
        {(['publisher', 'offer'] as const).map((kind) => (
          <label key={kind}>
            Review {kind}
            <select
              className="text-input"
              aria-label={'Review ' + kind}
              value={draft[(kind + '_id') as keyof typeof draft]}
              onChange={(e) =>
                setDraft({ ...draft, [kind + '_id']: e.target.value })
              }
            >
              <option value="">All</option>
              {options[(kind + 's') as keyof typeof options].map((option) => (
                <option value={option.id} key={option.id}>
                  {option.name}
                </option>
              ))}
            </select>
          </label>
        ))}
        <label>
          Review signal
          <select
            className="text-input"
            aria-label="Review signal"
            value={draft.signal}
            onChange={(e) => setDraft({ ...draft, signal: e.target.value })}
          >
            <option value="">All signals</option>
            {Object.entries(reasons).map(([key, label]) => (
              <option key={key} value={key}>
                {label}
              </option>
            ))}
          </select>
        </label>
        <label>
          Minimum risk score
          <input
            className="text-input"
            type="number"
            min={0}
            max={100}
            disabled={view === 'clicks'}
            value={draft.min_score}
            onChange={(e) => setDraft({ ...draft, min_score: e.target.value })}
          />
        </label>
        <label>
          Review from (UTC)
          <input
            className="text-input"
            type="date"
            value={draft.from}
            onChange={(e) => setDraft({ ...draft, from: e.target.value })}
          />
        </label>
        <label>
          Review to (UTC)
          <input
            className="text-input"
            type="date"
            value={draft.to}
            onChange={(e) => setDraft({ ...draft, to: e.target.value })}
          />
        </label>
        <button className="button" disabled={busy}>
          Apply review filters
        </button>
      </form>
      <button
        className="button"
        disabled={busy || !data}
        onClick={() => void download()}
      >
        Export filtered evidence CSV
      </button>
      {canDecide && view === 'pending' && (
        <div className="reviewBulk">
          <label>
            Bulk decision reason
            <input
              className="text-input"
              maxLength={500}
              value={bulkReason}
              onChange={(e) => setBulkReason(e.target.value)}
              placeholder="How were these events verified?"
            />
          </label>
          <div className="trafficTabs">
            <button
              disabled={busy || !data?.items.length}
              onClick={() =>
                setSelected(
                  (data?.items ?? []).flatMap((r) =>
                    r.conversion_id ? [r.conversion_id] : []
                  )
                )
              }
            >
              Select this page
            </button>
            <button
              disabled={busy || !selected.length}
              onClick={() => void bulk('released')}
            >
              Release selected ({selected.length})
            </button>
            <button
              disabled={busy || !selected.length}
              onClick={() => void bulk('excluded')}
            >
              Exclude selected
            </button>
          </div>
        </div>
      )}
      <p className="panel__muted">
        Holds keep conversions out of payout batches. Warnings alone allow
        payment. Agency reports retain held conversions. Publisher access and
        callbacks wait for release.
      </p>
      <details>
        <summary>How flags work</summary>
        <p>
          Scores use the agency policy in effect when the conversion first
          finalized. Monitor mode records warnings. Review mode holds scores at
          or above the saved threshold. Shared networks and fast checkouts can
          trigger signals. Verify the order with the advertiser before deciding.
        </p>
      </details>
      {error && <p role="alert">{error}</p>}
      <span role="status">
        {!data && !error ? 'Loading reviews…' : message}
      </span>
      {data && !data.items.length && (
        <p className="panel__muted">
          {view === 'pending'
            ? 'No payouts awaiting review.'
            : 'No matching activity.'}
        </p>
      )}
      {data?.items.map((row) => (
        <article key={row.conversion_id ?? row.click_id}>
          {canDecide && view === 'pending' && row.conversion_id && (
            <label className="reviewSelect">
              <input
                type="checkbox"
                aria-label={'Select review ' + row.conversion_id}
                disabled={busy}
                checked={selected.includes(row.conversion_id)}
                onChange={(e) =>
                  setSelected(
                    e.target.checked
                      ? [...selected, row.conversion_id!]
                      : selected.filter((id) => id !== row.conversion_id)
                  )
                }
              />
              Select conversion for bulk review
            </label>
          )}
          <div className="trafficHead">
            <strong>
              {row.publisher} · {row.offer}
            </strong>
            <small>{new Date(row.created_at).toLocaleString()}</small>
          </div>
          <div className="trafficTabs">
            {row.signals.split(',').map((s) => (
              <span key={s}>{reasons[s] ?? s}</span>
            ))}
          </div>
          {row.conversion_id && (
            <div>
              {row.event_type} · USD {Number(row.publisher_payout).toFixed(2)} ·{' '}
              {(row.latency_ms / 1000).toFixed(2)} s after click ·{' '}
              {row.converted} of {row.clicks} clicks converted in{' '}
              {row.evidence?.policy.cvr_window_hours ?? 24}h
            </div>
          )}
          {row.verification_state && (
            <small>
              Advertiser verification ·{' '}
              {row.verification_state.replaceAll('_', ' ')} · Transaction ·{' '}
              {row.external_event_id ?? 'Not supplied'}
            </small>
          )}
          {row.risk_score != null && (
            <details className="trafficEvidence">
              <summary>
                Risk score {row.risk_score}/100 · policy revision{' '}
                {row.policy_version}
              </summary>
              {row.evidence && (
                <>
                  <dl>
                    {row.evidence.policy_sources && (
                      <>
                        <dt>Policy sources</dt>
                        <dd>
                          Agency {row.evidence.policy_sources.agency_version} ·
                          Publisher{' '}
                          {row.evidence.policy_sources.publisher?.version ??
                            'default'}{' '}
                          · Offer{' '}
                          {row.evidence.policy_sources.offer?.version ??
                            'default'}
                        </dd>
                      </>
                    )}
                    <dt>Assessment mode</dt>
                    <dd>{row.evidence.policy.mode}</dd>
                    <dt>Hold threshold</dt>
                    <dd>{row.evidence.policy.hold_score}</dd>
                    <dt>Minimum latency</dt>
                    <dd>{row.evidence.policy.min_latency_seconds}s</dd>
                    <dt>Maximum latency</dt>
                    <dd>
                      {row.evidence.policy.max_latency_hours === null
                        ? 'Disabled'
                        : row.evidence.policy.max_latency_hours + 'h'}
                    </dd>
                    <dt>Conversions on click/event</dt>
                    <dd>
                      {row.evidence.same_click_events ?? 'Check disabled'} /{' '}
                      {row.evidence.policy.max_conversions_per_click ??
                        'unlimited'}
                    </dd>
                    <dt>Matched block rules</dt>
                    <dd>{row.evidence.matched_rule_ids.length}</dd>
                  </dl>
                  {row.evidence.signals.map((signal) => (
                    <small key={signal.signal}>
                      {reasons[signal.signal] ?? signal.signal} · +
                      {signal.weight}
                    </small>
                  ))}
                </>
              )}
            </details>
          )}
          <small>
            {row.conversion_id} {row.click_id}
          </small>
          {row.reviewed_at && (
            <p>
              {row.note} · {row.reviewer_id} ·{' '}
              {new Date(row.reviewed_at).toLocaleString()}
            </p>
          )}
          {view === 'pending' && canDecide && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const state = (
                  e.nativeEvent as SubmitEvent
                ).submitter?.getAttribute('value');
                const note = String(
                  new FormData(e.currentTarget).get('note')
                ).trim();
                if (note && state && row.conversion_id)
                  void decide(row.conversion_id, state, note);
              }}
            >
              <input
                className="text-input"
                name="note"
                aria-label="Decision reason"
                required
                pattern=".*\S.*"
                maxLength={500}
                placeholder="Record how you verified this order"
              />
              <button disabled={busy} value="released">
                Release payout
              </button>
              <button disabled={busy} value="excluded">
                Exclude payout
              </button>
            </form>
          )}
        </article>
      ))}
      {data && (page > 0 || data.more) && (
        <div className="trafficTabs">
          <button disabled={busy || !page} onClick={() => setPage(page - 1)}>
            Previous
          </button>
          Page {page + 1}
          <button
            disabled={busy || !data.more}
            onClick={() => setPage(page + 1)}
          >
            Next
          </button>
        </div>
      )}
    </section>
  );
}
