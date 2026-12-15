'use client';
import { useEffect, useState } from 'react';
import type { OfferAssignment } from '@meridian/contracts';
import { Copy, FlaskConical, Link2, RefreshCw } from 'lucide-react';
import { apiFetch, getErrorMessage } from '../../lib/api';
import './tracking-tools.css';

type Integration = {
  advertiser_id: string;
  auth_mode: string;
  callback_mode: string;
  method: string;
  configured: boolean;
  callback_url?: string | null;
  events: { event_code: string; event_name: string }[];
  deliveries: {
    conversion_id: string;
    state: string;
    http_status: number | null;
    attempts: number;
    created_at: string;
  }[];
};
type Simulation = {
  click_id: string;
  redirect_url: string;
  conversion_id?: string;
  advertiser_payout?: string;
  publisher_payout?: string;
  eligible?: boolean;
  callback_preview?: string;
};
const fields = [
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
];
const base = (process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:3001')
  .trim()
  .replace(/\/+$/, '');
function Snippet({ title, value }: { title: string; value: string }) {
  const [copied, setCopied] = useState('');
  return (
    <div className="trackingSnippet">
      <strong>{title}</strong>
      <code>{value}</code>
      <button
        className="button"
        type="button"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(value);
            setCopied(value);
          } catch {
            setCopied('manual');
          }
        }}
      >
        <Copy size={14} />
        {copied === value
          ? 'Copied'
          : copied === 'manual'
            ? 'Select text above'
            : 'Copy ' + title.toLowerCase()}
      </button>
    </div>
  );
}

export function TrackingTools({ assignment }: { assignment: OfferAssignment }) {
  const path = '/tracking/assignments/' + assignment.id;
  const [meta, setMeta] = useState<Integration>();
  const [params, setParams] = useState<Record<string, string>>({});
  const [event, setEvent] = useState('');
  const [mode, setMode] = useState('inherit'),
    [method, setMethod] = useState('GET');
  const [template, setTemplate] = useState('');
  const [result, setResult] = useState<Simulation>();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');
  const [clicks, setClicks] = useState<{ id: string; clicked_at: string }[]>();
  const [order, setOrder] = useState('test-order-1');
  const [seen, setSeen] = useState<string[]>([]);
  useEffect(() => {
    let live = true;
    apiFetch<Integration>(path)
      .then((data) => {
        if (live) {
          setMeta(data);
          setEvent(data.events[0]?.event_code ?? '');
          setMode(data.callback_mode);
          setMethod(data.method);
          setTemplate(data.callback_url ?? '');
        }
      })
      .catch((e) => {
        if (live) setError(getErrorMessage(e));
      });
    return () => {
      live = false;
    };
  }, [path]);
  const attribution = Object.fromEntries(
    Object.entries(params).filter(([, v]) => v)
  );
  const query = new URLSearchParams(attribution).toString();
  const link =
    base + assignment.tracking_link.tracking_path + (query ? '?' + query : '');
  async function run(action: 'save' | 'simulate' | 'refresh') {
    setError('');
    setMessage('');
    setBusy(true);
    try {
      if (action === 'save') {
        const updated = await apiFetch<Integration>(path, {
          method: 'PATCH',
          body: JSON.stringify({
            mode,
            method,
            callback_url: template.trim() || null,
          }),
        });
        setMeta(updated);
        setTemplate(updated.callback_url ?? '');
        setResult(undefined);
        setMessage(
          updated.configured ? 'Callback saved.' : 'Callback disabled.'
        );
      } else if (action === 'refresh') {
        const [details, history] = await Promise.all([
          apiFetch<Integration>(path),
          apiFetch<{ clicks: { id: string; clicked_at: string }[] }>(
            '/tracking/clicks?assignment_id=' + assignment.id
          ),
        ]);
        setMeta(details);
        setClicks(history.clicks.slice(0, 5));
      } else {
        if (event && seen.includes(order.trim())) {
          setMessage('Duplicate test order. No additional conversion counted.');
          return;
        }
        const sample = await apiFetch<Simulation>(path + '/simulate', {
          method: 'POST',
          body: JSON.stringify({ event_type: event || undefined, attribution }),
        });
        if (event) setSeen((prev) => [...prev, order.trim()]);
        setResult(sample);
      }
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  const postback =
    meta && event
      ? base +
        '/goal?advertiser_id=' +
        meta.advertiser_id +
        '&event_type=' +
        event +
        '&click_id={click_id}&external_event_id={order_id}'
      : '';
  return (
    <section className="trackingTools">
      <h3>
        <Link2 size={17} /> Tracking tools
      </h3>
      <Snippet title="Tracking link" value={link} />
      <details>
        <summary>Sub IDs and campaign parameters</summary>
        <div className="panel-grid">
          {fields.map((k) => (
            <label key={k} className="form-field">
              <span>{k}</span>
              <input
                className="text-input"
                disabled={busy}
                maxLength={255}
                value={params[k] ?? ''}
                onChange={(e) => {
                  setParams({ ...params, [k]: e.target.value });
                  setResult(undefined);
                }}
              />
            </label>
          ))}
        </div>
      </details>
      {meta && (
        <>
          <label className="form-field">
            <span>Conversion event</span>
            <select
              className="text-input"
              disabled={busy}
              value={event}
              onChange={(e) => {
                setEvent(e.target.value);
                setResult(undefined);
              }}
            >
              <option value="">Click only</option>
              {meta.events.map((e) => (
                <option key={e.event_code} value={e.event_code}>
                  {e.event_name} ({e.event_code})
                </option>
              ))}
            </select>
          </label>
          {postback && (
            <details>
              <summary>Advertiser postback</summary>
              <p>
                Pass the click ID in your redirect URL. The advertiser must
                replace both placeholders with the recorded click ID and a
                unique order ID. Calling these endpoints records real
                conversions.
              </p>
              <p>
                {meta.auth_mode === 'disabled'
                  ? 'Postbacks disabled. Configure credentials under Advertisers.'
                  : meta.auth_mode === 'hmac'
                    ? 'HMAC signature required. See Advertisers for signing instructions.'
                    : 'Send X-API-Key from the advertiser server.'}
              </p>
              <Snippet title="GET template" value={postback} />
              <Snippet
                title="POST endpoint"
                value={base + '/conversions/ingest'}
              />
              <Snippet
                title="JSON body"
                value={JSON.stringify(
                  {
                    advertiser_id: meta.advertiser_id,
                    event_type: event,
                    click_id: '{click_id}',
                    external_event_id: '{order_id}',
                  },
                  null,
                  2
                )}
              />
            </details>
          )}
          <details>
            <summary>
              Publisher callback · {meta.configured ? 'Enabled' : 'Off'}
            </summary>
            <p>
              Use the publisher default or override this assignment. Custom
              destinations never inherit authentication. POST sends query values
              as form fields.
            </p>
            <label className="form-field">
              Callback source
              <select
                className="text-input"
                value={mode}
                onChange={(e) => setMode(e.target.value)}
              >
                <option value="inherit">Publisher default</option>
                <option value="custom">Custom URL</option>
                <option value="disabled">Disabled</option>
              </select>
            </label>
            {mode === 'custom' && (
              <>
                <label className="form-field">
                  Method
                  <select
                    className="text-input"
                    value={method}
                    onChange={(e) => setMethod(e.target.value)}
                  >
                    <option>GET</option>
                    <option>POST</option>
                  </select>
                </label>
                <label className="form-field">
                  <span>Callback URL</span>
                  <textarea
                    className="text-input"
                    rows={3}
                    disabled={busy}
                    value={template}
                    maxLength={2048}
                    placeholder="https://partner.example/notify?id={conversion_id}&ref={sub1}&amount={payout}"
                    onChange={(e) => setTemplate(e.target.value)}
                  />
                </label>
                <small>
                  {
                    'Use {conversion_id}, {event_type}, {payout} and redirect macros in query values.'
                  }
                </small>
              </>
            )}
            <button
              type="button"
              className="button"
              disabled={busy || (mode === 'custom' && !template.trim())}
              onClick={() => run('save')}
            >
              Save callback
            </button>
          </details>
          <details>
            <summary>Tracking simulator</summary>
            <p>
              Dry run using saved settings. No redirect, network delivery,
              report entry or payout. Each run samples eligibility with a new
              ID.
            </p>
            {event && (
              <label className="form-field">
                <span>Test order ID</span>
                <input
                  className="text-input"
                  value={order}
                  disabled={busy}
                  onChange={(e) => {
                    setOrder(e.target.value);
                    setResult(undefined);
                  }}
                />
              </label>
            )}
            <button
              type="button"
              className="button button--primary"
              disabled={busy || (!!event && !order.trim())}
              onClick={() => run('simulate')}
            >
              <FlaskConical size={15} /> Simulate{' '}
              {event ? 'conversion' : 'click'}
            </button>
            {result && (
              <div className="simulation">
                <strong>Simulated destination</strong>
                <code>{result.redirect_url}</code>
                <p>Click ID · {result.click_id}</p>
                {!assignment.redirect_url.includes('{click_id}') && (
                  <p>
                    {
                      'Add ?cid={click_id} or &cid={click_id} to the redirect URL for click ID attribution.'
                    }
                  </p>
                )}
                {result.conversion_id && (
                  <>
                    <p>
                      Advertiser USD {result.advertiser_payout} · Publisher USD{' '}
                      {result.publisher_payout} · Margin USD{' '}
                      {(
                        Number(result.advertiser_payout) -
                        Number(result.publisher_payout)
                      ).toFixed(2)}
                    </p>
                    <p>
                      Callback ·{' '}
                      {!result.eligible
                        ? 'Suppressed'
                        : meta.configured
                          ? 'Eligible'
                          : 'Not configured'}
                    </p>
                    {result.callback_preview && (
                      <code>{result.callback_preview}</code>
                    )}
                  </>
                )}
              </div>
            )}
            {seen.length > 0 && (
              <small>
                {seen.length} simulated orders in this panel. Reuse an ID to
                preview duplicate handling.
              </small>
            )}
          </details>
          <details>
            <summary>Live clicks and deliveries</summary>
            <button
              type="button"
              className="button"
              disabled={busy}
              onClick={() => run('refresh')}
            >
              <RefreshCw size={14} /> Refresh history
            </button>
            {clicks && (
              <>
                <strong>Latest clicks</strong>
                {clicks.length === 0 && <p>No clicks yet.</p>}
                {clicks.map((c) => (
                  <p key={c.id}>
                    {c.id} · {new Date(c.clicked_at).toLocaleString()}
                  </p>
                ))}
              </>
            )}
            <strong>Recent callbacks</strong>
            {!meta.deliveries.length && <p>No deliveries yet.</p>}
            {meta.deliveries.map((d) => (
              <p key={d.conversion_id}>
                {d.conversion_id} · {d.state} {d.http_status} · {d.attempts}{' '}
                attempts
              </p>
            ))}
          </details>
        </>
      )}
      {error && <p role="alert">{error}</p>}
      {message && <p role="status">{message}</p>}
    </section>
  );
}
