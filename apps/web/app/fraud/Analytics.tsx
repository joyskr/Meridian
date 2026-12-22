'use client';
import { useEffect, useState } from 'react';
import { apiFetch, getErrorMessage } from '../../lib/api';
import type { Option } from './Overrides';
type Summary = {
  finalized: number;
  flagged: number;
  pending: number;
  excluded: number;
  unverified: number;
  average_score: string;
  held_publisher_amount: string;
};
type Row = Summary & { id: string; name: string; flagged_rate: number };
type Analytics = {
  summary: Summary;
  publishers: Row[];
  offers: Row[];
  sources: Row[];
  trend: (Summary & { date: string })[];
};
export type Alert = {
  id: string;
  title: string;
  detail: string;
  acknowledged_at: string | null;
};
export function Analytics({
  offers,
  publishers,
  canWrite,
}: {
  offers: Option[];
  publishers: Option[];
  canWrite: boolean;
}) {
  const [days, setDays] = useState('30'),
    [publisher, setPublisher] = useState(''),
    [offer, setOffer] = useState(''),
    [group, setGroup] = useState<'publishers' | 'offers' | 'sources'>(
      'publishers'
    ),
    [data, setData] = useState<Analytics>(),
    [alerts, setAlerts] = useState<Alert[]>([]),
    [error, setError] = useState(''),
    [revision, setRevision] = useState(0),
    [busy, setBusy] = useState(false);
  const query = new URLSearchParams({
    days,
    ...(publisher ? { publisher_id: publisher } : {}),
    ...(offer ? { offer_id: offer } : {}),
  }).toString();
  useEffect(() => {
    let live = true;
    setData(undefined);
    setError('');
    Promise.all([
      apiFetch<Analytics>('/fraud/analytics?' + query),
      apiFetch<{ alerts: Alert[] }>('/fraud/alerts'),
    ])
      .then(([next, current]) => {
        if (live) {
          setData(next);
          setAlerts(current.alerts);
        }
      })
      .catch((e) => {
        if (live) setError(getErrorMessage(e));
      });
    return () => {
      live = false;
    };
  }, [query, revision]);
  async function acknowledge(id: string) {
    setBusy(true);
    setError('');
    try {
      const next = await apiFetch<{ alerts: Alert[] }>(
        '/fraud/alerts/' + encodeURIComponent(id) + '/acknowledge',
        { method: 'POST' }
      );
      setAlerts(next.alerts);
      window.dispatchEvent(new Event('fraud-alerts-updated'));
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <article className="panel fraudPanel">
        <header>
          <h2>Risk overview</h2>
          <button className="button" onClick={() => setRevision((r) => r + 1)}>
            Refresh risk overview
          </button>
        </header>
        <div className="fraudFields">
          <label>
            Risk period
            <select
              className="text-input"
              value={days}
              onChange={(e) => setDays(e.target.value)}
            >
              {['7', '30', '90'].map((v) => (
                <option key={v} value={v}>
                  Last {v} UTC days
                </option>
              ))}
            </select>
          </label>
          <label>
            Risk publisher
            <select
              className="text-input"
              value={publisher}
              onChange={(e) => setPublisher(e.target.value)}
            >
              <option value="">All publishers</option>
              {publishers.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </label>
          <label>
            Risk offer
            <select
              className="text-input"
              value={offer}
              onChange={(e) => setOffer(e.target.value)}
            >
              <option value="">All offers</option>
              {offers.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </label>
        </div>
        {error && <p role="alert">{error}</p>}
        {!data ? (
          <p>Loading risk summary…</p>
        ) : (
          <>
            <div className="fraudMetricGrid">
              {[
                ['Finalized events', data.summary.finalized],
                ['Flagged events', data.summary.flagged],
                ['Awaiting review', data.summary.pending],
                ['Excluded events', data.summary.excluded],
                ['Awaiting record match', data.summary.unverified],
                [
                  'Held publisher amount',
                  'USD ' +
                    Number(data.summary.held_publisher_amount).toFixed(2),
                ],
              ].map(([label, value]) => (
                <div key={label}>
                  <span>{label}</span>
                  <strong>{value}</strong>
                </div>
              ))}
            </div>
            <p>
              Risk rates count conversion events, including multiple events from
              a click. Held amounts are saved publisher commissions, not payment
              confirmations.
            </p>
          </>
        )}
      </article>
      <article className="panel fraudPanel">
        <h2>Agency alerts</h2>
        <p>
          These live notices cover the whole agency. Acknowledging a notice does
          not approve or release conversions.
        </p>
        {!alerts.length ? (
          <p>No active risk alerts.</p>
        ) : (
          alerts.map((alert) => (
            <div className="fraudAlert" key={alert.id}>
              <div>
                <strong>{alert.title}</strong>
                <p>{alert.detail}</p>
              </div>
              {alert.acknowledged_at ? (
                <small>
                  Acknowledged{' '}
                  {new Date(alert.acknowledged_at).toLocaleString()}
                </small>
              ) : (
                canWrite && (
                  <button
                    className="button"
                    disabled={busy}
                    onClick={() => void acknowledge(alert.id)}
                  >
                    Acknowledge alert
                  </button>
                )
              )}
            </div>
          ))
        )}
      </article>
      {data && (
        <>
          <article className="panel fraudPanel">
            <header>
              <h2>Partner quality</h2>
              <select
                className="text-input"
                aria-label="Quality grouping"
                value={group}
                onChange={(e) => setGroup(e.target.value as typeof group)}
              >
                <option value="publishers">Publishers</option>
                <option value="offers">Offers</option>
                <option value="sources">UTM sources</option>
              </select>
            </header>
            <div className="fraudTable">
              <table>
                <thead>
                  <tr>
                    <th>
                      {group === 'sources' ? 'Source' : 'Partner / campaign'}
                    </th>
                    <th>Events</th>
                    <th>Flagged</th>
                    <th>Flagged rate</th>
                    <th>On hold</th>
                    <th>Excluded</th>
                    <th>Unverified</th>
                    <th>Average flagged risk</th>
                  </tr>
                </thead>
                <tbody>
                  {data[group].map((row) => (
                    <tr key={row.id}>
                      <td>{row.name || 'No source supplied'}</td>
                      <td>{row.finalized}</td>
                      <td>{row.flagged}</td>
                      <td>{row.flagged_rate}%</td>
                      <td>{row.pending}</td>
                      <td>{row.excluded}</td>
                      <td>{row.unverified}</td>
                      <td>{Number(row.average_score).toFixed(1)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!data[group].length && <p>No matching finalized events.</p>}
            <small>Top 20 groups in the selected period.</small>
          </article>
          <article className="panel fraudPanel">
            <h2>Daily risk activity</h2>
            <div className="fraudTable">
              <table>
                <thead>
                  <tr>
                    <th>UTC day</th>
                    <th>Finalized</th>
                    <th>Flagged</th>
                    <th>On hold</th>
                    <th>Excluded</th>
                  </tr>
                </thead>
                <tbody>
                  {data.trend.map((row) => (
                    <tr key={row.date}>
                      <td>{row.date.slice(0, 10)}</td>
                      <td>{row.finalized}</td>
                      <td>{row.flagged}</td>
                      <td>{row.pending}</td>
                      <td>{row.excluded}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </article>
        </>
      )}
    </>
  );
}
