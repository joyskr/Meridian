'use client';
import { useState, useEffect } from 'react';
import { apiFetch, getErrorMessage } from '../lib/api';
import './partner.css';

type Settings = {
  configured: boolean;
  enabled: boolean;
  allowed_ips?: string[];
  mode: string;
  callback_url?: string;
  method: string;
  authenticated: boolean;
  logs: {
    created_at: string;
    outcome?: string;
    state?: string;
    attempts?: number;
    http_status?: number;
    conversion_id?: string;
  }[];
};
export function PartnerIntegration({
  kind,
  id,
  role,
  initialKey,
}: {
  kind: 'advertisers' | 'publishers';
  id: string;
  role: string;
  initialKey?: string;
}) {
  const adv = kind === 'advertisers',
    admin = ['owner', 'admin'].includes(role),
    write = admin || role === 'manager';
  const path = '/integrations/' + kind + '/' + id;
  const [data, setData] = useState<Settings>(),
    [secret, setSecret] = useState(initialKey),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState(''),
    [error, setError] = useState('');
  const [ips, setIps] = useState(''),
    [enabled, setEnabled] = useState(false),
    [url, setUrl] = useState(''),
    [method, setMethod] = useState('GET'),
    [token, setToken] = useState(''),
    [remove, setRemove] = useState(false);
  function load(d: Settings) {
    setData(d);
    setIps(d.allowed_ips?.join(', ') ?? '');
    setEnabled(d.enabled);
    setUrl(d.callback_url ?? '');
    setMethod(d.method ?? 'GET');
    setToken('');
    setRemove(false);
  }
  useEffect(() => {
    let live = true;
    apiFetch<Settings>(path)
      .then((d) => {
        if (live) load(d);
      })
      .catch((e) => {
        if (live) setError(getErrorMessage(e));
      });
    return () => {
      live = false;
    };
  }, [path]);
  async function run(action: string, values: Record<string, unknown> = {}) {
    if (
      ((action === 'rotate' && data?.configured) || action === 'revoke') &&
      !confirm('This immediately invalidates the current credential. Continue?')
    )
      return;
    if (
      action === 'test' &&
      !confirm('Send a real test event to the saved publisher URL?')
    )
      return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      if (action !== 'refresh') {
        const result = await apiFetch<{ secret?: string; status?: number }>(
          path,
          { method: 'POST', body: JSON.stringify({ action, ...values }) }
        );
        if (action === 'rotate' || action === 'revoke')
          setSecret(result.secret);
        setMessage(
          action === 'test'
            ? result.status
              ? 'Test returned HTTP ' + result.status
              : 'Test delivery failed.'
            : action === 'retry'
              ? 'Retry queued.'
              : 'Changes saved.'
        );
      }
      load(await apiFetch<Settings>(path));
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="partner-settings" open={!!initialKey}>
      <summary>
        {adv ? 'Postback security' : 'Publisher callbacks'} ·{' '}
        {data
          ? adv
            ? data.enabled
              ? data.mode === 'hmac'
                ? 'HMAC'
                : 'API key'
              : 'Off'
            : data.authenticated
              ? 'Authenticated'
              : data.callback_url
                ? 'On'
                : 'Off'
          : 'Settings'}
      </summary>
      {secret && (
        <div className="partner-secret">
          <strong>Copy this secret now. It is shown once.</strong>
          <code>{secret}</code>
          <button type="button" onClick={() => setSecret(undefined)}>
            Dismiss secret
          </button>
        </div>
      )}
      {data && (
        <fieldset disabled={busy}>
          {adv ? (
            <>
              <small>Advertiser ID · {id}</small>
              <p>
                {data.mode === 'hmac'
                  ? 'Sign each server request with HMAC-SHA256.'
                  : 'Send the API key in the X-API-Key header from the advertiser server.'}{' '}
                See Assignments for conversion examples.
              </p>
              {data.mode === 'hmac' && (
                <small>
                  Sign the following values separated by a newline, with no
                  trailing newline. Use Unix seconds, a unique nonce (16–128
                  letters, digits, underscores or hyphens), uppercase method,
                  exact path including query and lowercase SHA-256 hex of the
                  raw body (empty for GET). Send X-Timestamp, X-Nonce and
                  X-Signature (hex) within five minutes.
                </small>
              )}
              {admin && (
                <>
                  <div>
                    <button
                      type="button"
                      onClick={() => run('rotate', { mode: 'api_key' })}
                    >
                      {data.configured ? 'Replace with' : 'Generate'} API key
                    </button>{' '}
                    <button
                      type="button"
                      onClick={() => run('rotate', { mode: 'hmac' })}
                    >
                      {data.configured ? 'Replace with' : 'Generate'} HMAC
                      secret
                    </button>
                  </div>
                  {data.configured && (
                    <>
                      <label>
                        <input
                          type="checkbox"
                          checked={enabled}
                          onChange={(e) => setEnabled(e.target.checked)}
                        />{' '}
                        Accept postbacks
                      </label>
                      <label>
                        Allowed IP addresses or CIDRs
                        <input
                          className="text-input"
                          value={ips}
                          placeholder="Comma separated · blank allows all"
                          onChange={(e) => setIps(e.target.value)}
                        />
                      </label>
                      <div>
                        <button
                          type="button"
                          onClick={() =>
                            run('settings', {
                              enabled,
                              allowed_ips: ips
                                .split(',')
                                .map((s) => s.trim())
                                .filter(Boolean),
                            })
                          }
                        >
                          Save access
                        </button>{' '}
                        <button type="button" onClick={() => run('revoke')}>
                          Revoke credential
                        </button>
                      </div>
                    </>
                  )}
                </>
              )}
            </>
          ) : (
            write && (
              <>
                <p>
                  Applies to inheriting assignments. Use a public HTTPS address
                  without secrets. POST sends query fields as form data.
                </p>
                {admin || !data.authenticated ? (
                  <>
                    <label>
                      Default callback URL
                      <input
                        className="text-input"
                        value={url}
                        maxLength={2048}
                        placeholder="https://partner.example/event?id={conversion_id}"
                        onChange={(e) => setUrl(e.target.value)}
                      />
                    </label>
                    <small>
                      {
                        'Query values support {click_id}, {conversion_id}, {event_type}, {payout}, {sub1}–{sub5} and campaign macros.'
                      }
                    </small>
                    <label>
                      Delivery method
                      <select
                        className="text-input"
                        value={method}
                        onChange={(e) => setMethod(e.target.value)}
                      >
                        <option>GET</option>
                        <option>POST</option>
                      </select>
                    </label>
                    {admin && (
                      <label>
                        Bearer token (optional)
                        <input
                          className="text-input"
                          type="password"
                          autoComplete="new-password"
                          disabled={remove}
                          value={token}
                          onChange={(e) => setToken(e.target.value)}
                        />
                      </label>
                    )}
                    {data.authenticated && (
                      <label>
                        <input
                          type="checkbox"
                          checked={remove}
                          onChange={(e) => setRemove(e.target.checked)}
                        />{' '}
                        Remove token. Changing URL or method also clears it
                        unless replaced.
                      </label>
                    )}
                    <button
                      type="button"
                      onClick={() =>
                        run('save', {
                          callback_url: url.trim() || null,
                          method,
                          token: remove ? null : token || undefined,
                        })
                      }
                    >
                      {url.trim()
                        ? 'Save callback'
                        : 'Disable default callback'}
                    </button>
                  </>
                ) : (
                  <small>
                    Only an owner or admin can change an authenticated callback.
                  </small>
                )}
                {data.callback_url && (
                  <button type="button" onClick={() => run('test')}>
                    Send test to saved URL
                  </button>
                )}
              </>
            )
          )}
          <strong>Recent {adv ? 'postbacks' : 'deliveries'}</strong>
          {!data.logs.length && <small>No activity yet.</small>}
          {data.logs.map((entry, i) => (
            <small key={i}>
              {new Date(entry.created_at).toLocaleString()} ·{' '}
              {entry.outcome ?? entry.state}{' '}
              {entry.http_status && 'HTTP ' + entry.http_status}{' '}
              {entry.conversion_id}{' '}
              {entry.attempts !== undefined && ' · Attempts ' + entry.attempts}{' '}
              {write && entry.state === 'failed' && (
                <button
                  type="button"
                  onClick={() =>
                    run('retry', { conversion_id: entry.conversion_id })
                  }
                >
                  Retry
                </button>
              )}
            </small>
          ))}
          <button type="button" onClick={() => run('refresh')}>
            Refresh saved settings and history
          </button>
        </fieldset>
      )}
      <span role="status">{busy ? 'Working…' : message}</span>
      {error && <p role="alert">{error}</p>}
    </details>
  );
}
