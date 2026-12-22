'use client';
import { useEffect, useState, type FormEvent } from 'react';
import { ShieldCheck } from 'lucide-react';
import type { CurrentOrganizationResponse } from '@meridian/contracts';
import { Finance } from '../../components/Finance';
import { apiFetch, getErrorMessage } from '../../lib/api';
import { TrafficReview } from '../payouts/TrafficReview';
import './fraud.css';
import { Advanced } from './Advanced';
type Settings = {
  mode: 'review' | 'monitor';
  hold_score: number;
  burst_clicks: number;
  burst_seconds: number;
  min_latency_seconds: number;
  max_latency_hours: number | null;
  cvr_min_clicks: number;
  cvr_percent: number;
  cvr_window_hours: number;
  max_conversions_per_click: number | null;
  block_automated_clicks: boolean;
};
type Data = {
  settings: Settings;
  version: number;
  blocks: {
    id: string;
    kind: string;
    value: string | null;
    label: string;
    created_at: string;
  }[];
  denials: { reason: string; count: number }[];
};
const fields: {
  key: Exclude<keyof Settings, 'mode' | 'block_automated_clicks'>;
  label: string;
  min: number;
  max: number;
  optional?: boolean;
}[] = [
  { key: 'hold_score', label: 'Hold at risk score', min: 1, max: 100 },
  { key: 'burst_clicks', label: 'IP burst click count', min: 2, max: 10000 },
  {
    key: 'burst_seconds',
    label: 'IP burst window (seconds)',
    min: 1,
    max: 3600,
  },
  {
    key: 'min_latency_seconds',
    label: 'Minimum conversion latency (seconds)',
    min: 0,
    max: 86400,
  },
  {
    key: 'max_latency_hours',
    label: 'Maximum conversion latency (hours)',
    min: 1,
    max: 87600,
    optional: true,
  },
  {
    key: 'cvr_min_clicks',
    label: 'CVR minimum sample (clicks)',
    min: 10,
    max: 1000000,
  },
  { key: 'cvr_percent', label: 'CVR warning threshold (%)', min: 1, max: 100 },
  { key: 'cvr_window_hours', label: 'CVR window (hours)', min: 1, max: 168 },
  {
    key: 'max_conversions_per_click',
    label: 'Maximum conversions per click and event',
    min: 1,
    max: 10000,
    optional: true,
  },
];
export function FraudClient() {
  const [section, setSection] = useState('overview');
  const [org, setOrg] = useState<CurrentOrganizationResponse>(),
    [data, setData] = useState<Data>(),
    [form, setForm] = useState<Settings>();
  const [error, setError] = useState(''),
    [message, setMessage] = useState(''),
    [busy, setBusy] = useState(false),
    [loaded, setLoaded] = useState(false),
    [revision, setRevision] = useState(0);
  const [kind, setKind] = useState<'ip' | 'source'>('source'),
    [value, setValue] = useState(''),
    [label, setLabel] = useState('');
  const canWrite =
    org?.membership?.role === 'owner' || org?.membership?.role === 'admin';
  useEffect(() => {
    let live = true;
    async function load() {
      setError('');
      setLoaded(false);
      setData(undefined);
      setForm(undefined);
      try {
        const organization = await apiFetch<CurrentOrganizationResponse>(
          '/organizations/current'
        );
        if (!live) return;
        setOrg(organization);
        if (organization.organization) {
          const next = await apiFetch<Data>('/fraud/settings');
          if (live) {
            setData(next);
            setForm(next.settings);
          }
        }
      } catch (e) {
        if (live) setError(getErrorMessage(e));
      } finally {
        if (live) setLoaded(true);
      }
    }
    void load();
    return () => {
      live = false;
    };
  }, [revision]);
  async function mutate(path: string, method: string, body?: unknown) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const next = await apiFetch<Data>(path, {
        method,
        body: body === undefined ? undefined : JSON.stringify(body),
      });
      setData(next);
      setForm(next.settings);
      setMessage(
        'Fraud controls updated. Existing assessments keep their saved evidence.'
      );
      return true;
    } catch (e) {
      setError(getErrorMessage(e));
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function save(e: FormEvent) {
    e.preventDefault();
    if (form && data)
      await mutate('/fraud/settings', 'PATCH', {
        version: data.version,
        settings: form,
      });
  }
  async function add(e: FormEvent) {
    e.preventDefault();
    if (await mutate('/fraud/blocks', 'POST', { kind, value, label })) {
      setValue('');
      setLabel('');
    }
  }
  return (
    <Finance
      icon={ShieldCheck}
      title="Fraud prevention"
      description="Control traffic risk, stop known sources and review suspicious conversions."
      error={error || null}
      needsOrg={loaded && !!org && !org.organization}
    >
      <div className="fraudToolbar">
        <button
          className="button"
          disabled={busy}
          onClick={() => {
            setMessage('');
            setRevision((r) => r + 1);
          }}
        >
          Refresh controls
        </button>
        <span role="status">
          {!loaded ? 'Loading fraud controls…' : message}
        </span>
      </div>
      {data && form && (
        <>
          <div className="fraudStats">
            <div>
              <span>Assessment mode</span>
              <strong>
                {data.settings.mode === 'review'
                  ? 'Review & hold'
                  : 'Monitor only'}
              </strong>
            </div>
            <div>
              <span>Blocked requests · last 24h</span>
              <strong>
                {data.denials.reduce((sum, r) => sum + Number(r.count), 0)}
              </strong>
            </div>
            <div>
              <span>Active block rules</span>
              <strong>{data.blocks.length} / 200</strong>
            </div>
          </div>
          <nav className="fraudSections" aria-label="Fraud prevention sections">
            {[
              ['overview', 'Overview'],
              ['agency', 'Agency policy'],
              ['overrides', 'Policy overrides'],
              ['verification', 'Advertiser verification'],
              ['reviews', 'Review queue'],
            ].map(([key, label]) => (
              <button
                className="button"
                aria-pressed={section === key}
                key={key}
                onClick={() => setSection(key)}
              >
                {label}
              </button>
            ))}
          </nav>
          {['overview', 'overrides', 'verification'].includes(section) && (
            <Advanced
              key={section + revision}
              section={section}
              canWrite={canWrite}
            />
          )}
          {section === 'agency' && (
            <>
              <article className="panel fraudPanel">
                <header>
                  <h2>Agency risk policy</h2>
                  <span>Revision {data.version}</span>
                </header>
                <p>
                  New conversions receive a saved risk score. In review mode,
                  the score can hold payouts, publisher visibility and callbacks
                  until an owner or admin releases the conversion. Business
                  approval remains a separate check.
                </p>
                <form onSubmit={save}>
                  <fieldset disabled={busy || !canWrite}>
                    <label>
                      Assessment mode
                      <select
                        className="text-input"
                        aria-label="Assessment mode"
                        value={form.mode}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            mode: e.target.value as Settings['mode'],
                          })
                        }
                      >
                        <option value="review">
                          Review and hold suspicious conversions
                        </option>
                        <option value="monitor">
                          Monitor only · record warnings
                        </option>
                      </select>
                    </label>
                    <div className="fraudFields">
                      {fields.map((field) => (
                        <label key={field.key}>
                          {field.label}
                          <input
                            className="text-input"
                            type="number"
                            min={field.min}
                            max={field.max}
                            step={field.key === 'cvr_percent' ? 'any' : 1}
                            required={!field.optional}
                            placeholder={
                              field.optional
                                ? 'Blank disables this check'
                                : undefined
                            }
                            value={form[field.key] ?? ''}
                            onChange={(e) =>
                              setForm({
                                ...form,
                                [field.key]:
                                  e.target.value === ''
                                    ? null
                                    : Number(e.target.value),
                              })
                            }
                          />
                        </label>
                      ))}
                    </div>
                    <label className="fraudCheck">
                      <input
                        type="checkbox"
                        checked={form.block_automated_clicks}
                        onChange={(e) =>
                          setForm({
                            ...form,
                            block_automated_clicks: e.target.checked,
                          })
                        }
                      />{' '}
                      Block recognized bots and scripted clients before
                      recording a click
                    </label>
                    <p className="panel__muted">
                      Explicit block rules and bot blocking apply in review
                      mode. Monitor mode lets traffic through and records
                      warnings. Bursts and conversion rates indicate risk;
                      shared networks and legitimate repeat purchases can
                      trigger them.
                    </p>
                    {canWrite && (
                      <button className="button button--primary" type="submit">
                        Save risk policy
                      </button>
                    )}
                  </fieldset>
                </form>
                <details>
                  <summary>Scoring and deployment</summary>
                  <p>
                    Automated clients, conversions before clicks, high
                    conversion rates and excess conversions per click score 70.
                    Bursts, fast and late conversions score 25. Explicit blocked
                    sources or IPs score 100. Signals add up to 100. The default
                    hold threshold is 50.
                  </p>
                  <p>
                    IP rules use the address observed by the API. Your
                    deployment must forward the real address through verified
                    TRUSTED_PROXY_CIDRS. Addresses are normalized and stored as
                    keyed hashes. Changing SESSION_SECRET requires reissuing IP
                    block rules. These checks do not verify purchases, completed
                    plays or proxy/VPN reputation.
                  </p>
                </details>
              </article>
              <article className="panel fraudPanel">
                <header>
                  <h2>Known traffic blocks</h2>
                  <span>{data.blocks.length} rules</span>
                </header>
                <p>
                  Use exact IPs or the tracking link’s utm_source. IP values are
                  not returned after saving. Use a descriptive label without the
                  address. Source matching is case-sensitive.
                </p>
                {canWrite && (
                  <form className="fraudBlockForm" onSubmit={add}>
                    <fieldset disabled={busy}>
                      <label>
                        Rule type
                        <select
                          className="text-input"
                          aria-label="Rule type"
                          value={kind}
                          onChange={(e) =>
                            setKind(e.target.value as 'ip' | 'source')
                          }
                        >
                          <option value="source">UTM source</option>
                          <option value="ip">Exact IP address</option>
                        </select>
                      </label>
                      <label>
                        Rule value
                        <input
                          className="text-input"
                          value={value}
                          onChange={(e) => setValue(e.target.value)}
                          maxLength={255}
                          required
                          placeholder={
                            kind === 'ip'
                              ? 'IPv4 or IPv6 · no CIDR'
                              : 'e.g. suspicious-placement'
                          }
                        />
                      </label>
                      <label>
                        Rule label
                        <input
                          className="text-input"
                          value={label}
                          onChange={(e) => setLabel(e.target.value)}
                          maxLength={100}
                          required
                          placeholder="Reason or case reference"
                        />
                      </label>
                      <button className="button" type="submit">
                        Add block rule
                      </button>
                    </fieldset>
                  </form>
                )}
                {!data.blocks.length ? (
                  <p>No explicit blocks configured.</p>
                ) : (
                  <ul className="fraudRules">
                    {data.blocks.map((rule) => (
                      <li key={rule.id}>
                        <div>
                          <strong>{rule.label}</strong>
                          <small>
                            {rule.kind === 'ip'
                              ? 'Exact IP · address hidden'
                              : `Source · ${rule.value}`}{' '}
                            · {new Date(rule.created_at).toLocaleDateString()}
                          </small>
                        </div>
                        {canWrite && (
                          <button
                            className="button"
                            disabled={busy}
                            onClick={() => {
                              if (confirm('Remove this traffic block?'))
                                void mutate(
                                  '/fraud/blocks/' + rule.id,
                                  'DELETE'
                                );
                            }}
                          >
                            Remove rule
                          </button>
                        )}
                      </li>
                    ))}
                  </ul>
                )}
              </article>
            </>
          )}
          {section === 'reviews' && (
            <TrafficReview key={revision} canDecide={canWrite} />
          )}
        </>
      )}
    </Finance>
  );
}
