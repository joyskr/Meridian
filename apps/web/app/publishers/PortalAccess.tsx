'use client';
import { useEffect, useState } from 'react';
import { apiFetch, getErrorMessage } from '../../lib/api';
import '../../components/partner.css';

type Account = {
  status: string;
  email: string;
  conversions: boolean;
  earnings: boolean;
  payments: boolean;
  manage_postbacks: boolean;
  retry_postbacks: boolean;
  reports: boolean;
  export_reports: boolean;
  last_login?: string;
  challenge_expires?: string;
};
type Settings = {
  account: Account | null;
  email_delivery: boolean;
  activity: { action: string; created_at: string }[];
};
export type Delivery = {
  delivery: 'manual' | 'sent' | 'failed' | 'none';
  link?: string;
};
export function PortalAccess({
  id,
  contact,
  initial,
}: {
  id: string;
  contact: string;
  initial?: Delivery;
}) {
  const path = '/publishers/' + id + '/portal';
  const [data, setData] = useState<Settings>(),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [result, setResult] = useState(initial);
  const [email, setEmail] = useState(contact),
    [conversions, setConversions] = useState(true),
    [earnings, setEarnings] = useState(true);
  const [permissions, setPermissions] = useState({
    payments: true,
    manage_postbacks: false,
    retry_postbacks: false,
    reports: true,
    export_reports: true,
  });
  function load(settings: Settings) {
    setData(settings);
    if (settings.account && settings.account.status !== 'disabled') {
      setEmail(settings.account.email);
      setConversions(settings.account.conversions);
      setEarnings(settings.account.earnings);
      setPermissions({
        payments: settings.account.payments ?? true,
        manage_postbacks: settings.account.manage_postbacks,
        retry_postbacks: settings.account.retry_postbacks,
        reports: settings.account.reports,
        export_reports: settings.account.export_reports,
      });
    }
  }
  useEffect(() => {
    let live = true;
    apiFetch<Settings>(path)
      .then((s) => {
        if (live) load(s);
      })
      .catch((e) => {
        if (live) setError(getErrorMessage(e));
      });
    return () => {
      live = false;
    };
  }, [path]);
  const account = data?.account;
  const off = !account || account.status === 'disabled';
  async function change(action: string) {
    if (
      action === 'disable' &&
      !confirm(
        'Disable access, revoke all links and remove the password? A new invitation will be required.'
      )
    )
      return;
    setBusy(true);
    setError('');
    setResult(undefined);
    try {
      const response = await apiFetch<Delivery>(path, {
        method: 'POST',
        body: JSON.stringify({
          action,
          email,
          conversions,
          earnings,
          ...permissions,
        }),
      });
      setResult(response);
      load(await apiFetch<Settings>(path));
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="partner-settings" open={!!initial}>
      <summary>
        Publisher portal · {account?.status ?? (data ? 'off' : 'settings')}
      </summary>
      {data && (
        <fieldset disabled={busy}>
          <small>Publisher ID · {id}</small>
          <label>
            Portal login email
            <input
              type="email"
              className="text-input"
              value={email}
              disabled={!off}
              onChange={(e) => setEmail(e.target.value)}
            />
          </label>
          <label>
            <input
              type="checkbox"
              checked={conversions}
              onChange={(e) => setConversions(e.target.checked)}
            />{' '}
            View approved conversions
          </label>
          <label>
            <input
              type="checkbox"
              disabled={!conversions}
              checked={conversions && earnings}
              onChange={(e) => setEarnings(e.target.checked)}
            />{' '}
            Show payout amounts
          </label>
          {Object.entries({
            reports: 'View reports',
            export_reports: 'Download CSV reports and statements',
            payments: 'View earnings and payment pages',
            manage_postbacks: 'Manage publisher default postbacks',
            retry_postbacks: 'Retry failed publisher postbacks',
          }).map(([key, label]) => (
            <label key={key}>
              <input
                type="checkbox"
                checked={permissions[key as keyof typeof permissions]}
                onChange={(e) =>
                  setPermissions({ ...permissions, [key]: e.target.checked })
                }
              />{' '}
              {label}
            </label>
          ))}
          <small>
            Postback editing and retries start disabled. Agency-managed defaults
            and assignment overrides stay protected. Removing payout visibility
            disables publisher-owned URLs that contain a payout macro.
          </small>
          {!data.email_delivery && (
            <small>
              Email delivery is off. Share the one-time link privately with the
              publisher.
            </small>
          )}
          {off ? (
            <button
              type="button"
              disabled={!email.trim()}
              onClick={() => change('invite')}
            >
              {data.email_delivery
                ? 'Send invitation'
                : 'Create invitation link'}
            </button>
          ) : (
            <>
              <small>
                Last login ·{' '}
                {account.last_login
                  ? new Date(account.last_login).toLocaleString()
                  : 'Never'}
              </small>
              {account.challenge_expires && (
                <small>
                  Link expiry ·{' '}
                  {new Date(account.challenge_expires).toLocaleString()}
                </small>
              )}
              <div>
                <button type="button" onClick={() => change('permissions')}>
                  Save permissions
                </button>{' '}
                {account.status === 'invited' && (
                  <button type="button" onClick={() => change('resend')}>
                    {data.email_delivery
                      ? 'Resend invitation'
                      : 'Replace invitation link'}
                  </button>
                )}
                {account.status === 'active' && (
                  <>
                    <button type="button" onClick={() => change('reset')}>
                      {data.email_delivery
                        ? 'Send password reset'
                        : 'Create password reset link'}
                    </button>{' '}
                    <button type="button" onClick={() => change('suspend')}>
                      Suspend access
                    </button>
                  </>
                )}
                {account.status === 'suspended' && (
                  <button type="button" onClick={() => change('resume')}>
                    Resume access
                  </button>
                )}{' '}
                <button type="button" onClick={() => change('disable')}>
                  Disable access
                </button>
              </div>
            </>
          )}
        </fieldset>
      )}
      {!!data?.activity?.length && (
        <details>
          <summary>Recent publisher activity</summary>
          {data.activity.map((r, i) => (
            <p key={i}>
              {r.action.replaceAll('_', ' ')} ·{' '}
              {new Date(r.created_at).toLocaleString()}
            </p>
          ))}
        </details>
      )}
      {result?.link && (
        <div className="partner-secret">
          <strong>
            Copy before closing. Anyone with this link can set the password.
          </strong>
          <input
            className="text-input"
            aria-label="One-time link"
            readOnly
            value={result.link}
            onFocus={(e) => e.target.select()}
          />
          <button type="button" onClick={() => setResult(undefined)}>
            Dismiss link
          </button>
        </div>
      )}
      <span role="status">
        {busy
          ? 'Saving…'
          : result?.delivery === 'sent'
            ? 'Email submitted for delivery.'
            : result?.delivery === 'failed'
              ? 'Email delivery failed. Check your provider and issue a new link.'
              : result?.delivery === 'none'
                ? 'Access updated.'
                : ''}
      </span>
      {error && <p role="alert">{error}</p>}
    </details>
  );
}
