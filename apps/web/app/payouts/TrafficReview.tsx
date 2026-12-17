'use client';
import { useState, useEffect } from 'react';
import { apiFetch, getErrorMessage } from '../../lib/api';
import './traffic.css';

type Review = {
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
  ip_burst: '10+ clicks from one IP in a minute',
  before_click: 'Conversion before click',
  fast_conversion: 'Under 2 seconds',
  high_conversion_rate: 'High conversion rate',
};
export function TrafficReview({ canDecide }: { canDecide: boolean }) {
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
    setError('');
    apiFetch<Result>('/traffic-reviews?state=' + view + '&offset=' + page * 25)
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
  }, [page, revision, view]);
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
              setPage(0);
              setMessage('');
            }}
          >
            {label} {value !== 'clicks' && data && (data.counts[value] ?? 0)}
          </button>
        ))}
      </div>
      <p className="panel__muted">
        Holds keep conversions out of payout batches. Warnings alone allow
        payment. Agency reports retain held conversions. Publisher access and
        callbacks wait for release.
      </p>
      <details>
        <summary>How flags work</summary>
        <p>
          We hold payouts for automated clients, conversions received before the
          click, multiple signals, or a conversion rate of at least 80% across
          20 or more clicks. We count distinct clicks for the same assignment
          and event over 24 hours. Shared networks and fast checkouts can
          trigger warnings. Verify the order with the advertiser before
          deciding.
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
              {row.converted} of {row.clicks} clicks converted in 24h
            </div>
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
