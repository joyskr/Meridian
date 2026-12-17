'use client';
import { useState, useEffect } from 'react';
import {
  Workspace,
  usePublisherData,
  LoadState,
  Refresh,
  type Identity,
} from '../Workspace';
import { apiFetch, getErrorMessage } from '../../../lib/api';
type Delivery = {
  conversion_id: string;
  created_at: string;
  state: string;
  attempts: number;
  http_status: number | null;
  inherited: boolean;
  retryable: boolean;
};
type Settings = {
  configured: boolean;
  agency_managed: boolean;
  callback_url?: string | null;
  method?: string;
  deliveries: Delivery[];
  more: boolean;
};
export default function Postbacks() {
  return <Workspace>{(user) => <PostbacksPanel user={user} />}</Workspace>;
}
function PostbacksPanel({ user }: { user: Identity }) {
  const [page, setPage] = useState(0),
    [url, setUrl] = useState(''),
    [method, setMethod] = useState('GET'),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [message, setMessage] = useState('');
  const {
    data,
    error: loadError,
    reload,
  } = usePublisherData<Settings>('/publisher/postbacks?page=' + page);
  useEffect(() => {
    if (data) {
      setUrl(data.callback_url ?? '');
      setMethod(data.method ?? 'GET');
    }
  }, [data]);
  async function action(action: string, id?: string) {
    if (
      action === 'test' &&
      !confirm('Send a real sample to your saved callback URL?')
    )
      return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const result = await apiFetch<{ http_status?: number | null }>(
        '/publisher/postbacks',
        {
          method: 'POST',
          body: JSON.stringify(
            action === 'save'
              ? { action, callback_url: url.trim() || null, method }
              : action === 'retry'
                ? { action, conversion_id: id }
                : { action }
          ),
        }
      );
      setMessage(
        action === 'test'
          ? result.http_status
            ? 'Test returned HTTP ' + result.http_status + '.'
            : 'Test delivery failed. Check the destination and try again.'
          : action === 'retry'
            ? 'Delivery queued for retry.'
            : 'Default callback saved.'
      );
      reload();
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  const macros = [
    'conversion_id',
    'click_id',
    'event_type',
    'offer_id',
    'assignment_id',
    'publisher_id',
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
    ...(user.earnings ? ['payout'] : []),
  ];
  return (
    <>
      <div className="pubTop">
        <div>
          <h2>Publisher postbacks</h2>
          <p>Receive approved conversion events on your server.</p>
        </div>
        <Refresh reload={reload} />
      </div>
      {error && <p role="alert">{error}</p>}
      <p role="status">{message}</p>
      {!data ? (
        <LoadState error={loadError} reload={reload} />
      ) : (
        <>
          <article>
            <h2>Default callback</h2>
            <p>
              Your default applies to campaigns that inherit publisher settings.
              Your agency may use a separate destination for individual
              assignments.
            </p>
            {data.agency_managed ? (
              <p>
                This default is managed by your agency. Contact them to change
                it or allow publisher management.
              </p>
            ) : !user.manage_postbacks ? (
              <p>Your agency has not enabled postback editing.</p>
            ) : (
              <form
                className="pubPostbackForm"
                onSubmit={(e) => {
                  e.preventDefault();
                  void action('save');
                }}
              >
                <fieldset disabled={busy}>
                  <label>
                    Callback URL
                    <input
                      value={url}
                      maxLength={2048}
                      onChange={(e) => setUrl(e.target.value)}
                      placeholder="https://your-server.example/conversion?id={conversion_id}"
                    />
                  </label>
                  <label>
                    Delivery method
                    <select
                      aria-label="Delivery method"
                      value={method}
                      onChange={(e) => setMethod(e.target.value)}
                    >
                      <option>GET</option>
                      <option>POST</option>
                    </select>
                  </label>
                  <small>
                    Use a public HTTPS URL. POST sends query fields as form
                    data. Leave the URL empty to disable the default.
                  </small>
                  <div className="pubControls">
                    <button>Save default</button>
                    {data.configured && (
                      <button type="button" onClick={() => action('test')}>
                        Test saved callback
                      </button>
                    )}
                  </div>
                </fieldset>
                <details>
                  <summary>Available query macros</summary>
                  <p className="pubMacroList">
                    {macros.map((k) => (
                      <code key={k}>{'{' + k + '}'}</code>
                    ))}
                  </p>
                </details>
              </form>
            )}
          </article>
          <article className="pubDelivery">
            <h2>Recent deliveries</h2>
            <p>
              Publishers should deduplicate events using the Idempotency-Key
              header. Failed deliveries retry automatically up to three
              attempts.
            </p>
            {!user.conversions ? (
              <p>Conversion access is disabled.</p>
            ) : !data.deliveries.length ? (
              <p>No delivery activity yet.</p>
            ) : (
              <>
                <div
                  className="pubTableWrap"
                  tabIndex={0}
                  role="region"
                  aria-label="Postback deliveries"
                >
                  <table>
                    <thead>
                      <tr>
                        <th>Conversion</th>
                        <th>Created</th>
                        <th>Status</th>
                        <th>Attempts</th>
                        <th>HTTP</th>
                        <th>Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.deliveries.map((d) => (
                        <tr key={d.conversion_id}>
                          <td>
                            <code>{d.conversion_id}</code>
                          </td>
                          <td>{new Date(d.created_at).toLocaleString()}</td>
                          <td>{d.state}</td>
                          <td>{d.attempts}</td>
                          <td>{d.http_status ?? '—'}</td>
                          <td>
                            {d.retryable ? (
                              <button
                                disabled={busy}
                                onClick={() => action('retry', d.conversion_id)}
                              >
                                Retry
                              </button>
                            ) : d.inherited ? (
                              'Publisher default'
                            ) : (
                              'Agency override'
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            )}
            {(page > 0 || data.more) && (
              <footer>
                <button
                  disabled={busy || !page}
                  onClick={() => setPage(page - 1)}
                >
                  Previous
                </button>
                Page {page + 1}
                <button
                  disabled={busy || !data.more}
                  onClick={() => setPage(page + 1)}
                >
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
