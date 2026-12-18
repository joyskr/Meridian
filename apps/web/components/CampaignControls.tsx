'use client';
import { useEffect, useState } from 'react';
import { apiFetch, getErrorMessage } from '../lib/api';
import './partner.css';
type Value = string | number | boolean | null | string[];
type Settings = Record<string, Value>;
type Data = {
  settings: Settings;
  availability: string | null;
  denials: { reason: string; created_at: string }[];
};
const labels: Record<string, string> = {
  inactive: 'Campaign paused or unavailable',
  fraud_ip_blocked: 'IP blocked by agency fraud policy',
  fraud_source_blocked: 'Source blocked by agency fraud policy',
  fraud_automated_client: 'Automated client blocked by agency fraud policy',
  not_started: 'Scheduled for later',
  ended: 'Schedule ended',
  link_expired: 'Tracking link expired',
  offer_cap: 'Offer conversion limit reached',
  assignment_cap: 'Assignment conversion limit reached',
  offer_budget: 'Offer budget reached',
  advertiser_budget: 'Advertiser monthly budget reached',
  country_target: 'Country restriction',
  device_target: 'Device restriction',
  os_target: 'Operating system restriction',
  source_target: 'Source restriction',
  blocked_source: 'Blocked source',
};
export function CampaignControls({
  kind,
  id,
  role,
}: {
  kind: 'offers' | 'assignments';
  id: string;
  role: string;
}) {
  const path = '/campaign-controls/' + kind + '/' + id;
  const [texts, setTexts] = useState<Record<string, string>>({});
  const [data, setData] = useState<Data>(),
    [form, setForm] = useState<Settings>({}),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [message, setMessage] = useState('');
  const write = ['owner', 'admin', 'manager'].includes(role),
    offer = kind === 'offers';
  useEffect(() => {
    let live = true;
    apiFetch<Data>(path)
      .then((r) => {
        if (live) {
          setData(r);
          setForm(r.settings);
          setTexts({});
        }
      })
      .catch((e) => {
        if (live) setError(getErrorMessage(e));
      });
    return () => {
      live = false;
    };
  }, [path]);
  function set(key: string, value: Value) {
    setForm((f) => ({ ...f, [key]: value }));
    setMessage('');
  }
  async function save() {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const r = await apiFetch<Data>(path, {
        method: 'PATCH',
        body: JSON.stringify(form),
      });
      setData(r);
      setForm(r.settings);
      setTexts({});
      setMessage('Campaign controls saved.');
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  function field(key: string, label: string, type = 'text', placeholder = '') {
    return (
      <label key={key}>
        {label}
        <input
          className="text-input"
          type={type}
          placeholder={placeholder}
          min={
            type === 'number'
              ? key === 'attribution_hours'
                ? 1
                : 0
              : undefined
          }
          value={form[key] == null ? '' : String(form[key])}
          onChange={(e) =>
            set(
              key,
              e.target.value === ''
                ? null
                : type === 'number'
                  ? Number(e.target.value)
                  : e.target.value
            )
          }
        />
      </label>
    );
  }
  function choices(key: string, options: string[]) {
    const selected = Array.isArray(form[key]) ? (form[key] as string[]) : [];
    return (
      <div>
        {options.map((v) => (
          <label
            style={{ display: 'inline-flex', gap: 5, marginRight: 12 }}
            key={v}
          >
            <input
              type="checkbox"
              checked={selected.includes(v)}
              onChange={(e) =>
                set(
                  key,
                  e.target.checked
                    ? [...selected, v]
                    : selected.filter((s) => s !== v)
                )
              }
            />
            {v}
          </label>
        ))}
      </div>
    );
  }
  function collection(key: string, label: string) {
    const selected = Array.isArray(form[key]) ? (form[key] as string[]) : [];
    return (
      <label>
        {label}
        <input
          className="text-input"
          value={texts[key] ?? selected.join(', ')}
          onChange={(e) => {
            setTexts((t) => ({ ...t, [key]: e.target.value }));
            set(
              key,
              e.target.value
                .split(',')
                .map((s) =>
                  key === 'countries' ? s.trim().toUpperCase() : s.trim()
                )
                .filter(Boolean)
            );
          }}
        />
      </label>
    );
  }
  return (
    <details className="partner-settings">
      <summary>
        {offer
          ? 'Attribution and campaign controls'
          : 'Assignment limits and link expiry'}
      </summary>
      {data && (
        <>
          <p>
            {data.availability
              ? (labels[data.availability] ?? data.availability)
              : 'No active limit reached'}
          </p>
          <fieldset disabled={busy || !write}>
            {offer && (
              <>
                <label>
                  Attribution model
                  <select
                    className="text-input"
                    aria-label="Attribution model"
                    value={String(form.attribution_model)}
                    onChange={(e) => set('attribution_model', e.target.value)}
                  >
                    <option value="strict">
                      Exact click or unique reference
                    </option>
                    <option value="first_click">First matching click</option>
                    <option value="last_click">Last matching click</option>
                  </select>
                </label>
                {field(
                  'attribution_hours',
                  'Attribution window (hours)',
                  'number',
                  'Blank preserves unlimited historical attribution'
                )}
                <small>
                  Explicit click IDs take precedence. Repeated Sub IDs can
                  select the first or last matching click within this offer.
                  Attribution windows apply to server receipt age.
                </small>
                <label>
                  <input
                    type="checkbox"
                    disabled={role !== 'owner' && role !== 'admin'}
                    checked={!!form.require_approval}
                    onChange={(e) => set('require_approval', e.target.checked)}
                  />{' '}
                  Require agency approval for new conversions
                </label>
                {field(
                  'fallback_url',
                  'Fallback URL',
                  'url',
                  'https://example.com/unavailable'
                )}
                <small>
                  Unavailable traffic uses this fallback, if set. Opening a
                  fallback creates no accepted click. Dates and conversion caps
                  are in the main offer form.
                </small>
                {['daily', 'monthly', 'overall'].map((period) =>
                  field(
                    period + '_budget',
                    period[0].toUpperCase() +
                      period.slice(1) +
                      ' advertiser revenue budget (USD)',
                    'text',
                    'Blank means no offer budget'
                  )
                )}
                <h4>Traffic targeting</h4>
                {collection(
                  'countries',
                  'Allowed country codes (comma-separated)'
                )}
                <small>
                  Country rules require verified location data from your
                  deployment’s trusted ingress. Missing location information
                  blocks traffic when a country restriction is set.
                </small>
                <label>Allowed device categories</label>
                {choices('devices', ['desktop', 'mobile', 'tablet', 'unknown'])}
                <label>Allowed operating systems</label>
                {choices('operating_systems', [
                  'android',
                  'ios',
                  'windows',
                  'macos',
                  'linux',
                  'unknown',
                ])}
                {collection(
                  'allowed_sources',
                  'Allowed UTM sources (comma-separated)'
                )}
                {collection(
                  'blocked_sources',
                  'Blocked UTM sources (comma-separated)'
                )}
                <small>
                  Empty lists allow all values. Device categories use the
                  browser’s user-agent string. Source restrictions use the
                  tracking link’s utm_source value.
                </small>
              </>
            )}
            {!offer &&
              ['daily', 'monthly', 'overall'].map((period) =>
                field(
                  period + '_cap',
                  period[0].toUpperCase() + period.slice(1) + ' conversion cap',
                  'number',
                  'Blank is unlimited · 0 stops new conversions'
                )
              )}
            <label>
              Tracking link expiry (UTC)
              <input
                className="text-input"
                type="datetime-local"
                value={
                  form.expires_at ? String(form.expires_at).slice(0, 16) : ''
                }
                onChange={(e) =>
                  set(
                    'expires_at',
                    e.target.value
                      ? new Date(e.target.value + 'Z').toISOString()
                      : null
                  )
                }
              />
            </label>
            {write && (
              <button type="button" className="button" onClick={save}>
                Save campaign controls
              </button>
            )}
          </fieldset>
          {!!data.denials.length && (
            <details>
              <summary>Recent unavailable traffic</summary>
              {data.denials.map((r, i) => (
                <small key={i}>
                  {new Date(r.created_at).toLocaleString()} ·{' '}
                  {labels[r.reason] ?? r.reason}
                  <br />
                </small>
              ))}
            </details>
          )}
        </>
      )}
      {error && <p role="alert">{error}</p>}
      <span role="status">{busy ? 'Saving…' : message}</span>
    </details>
  );
}
