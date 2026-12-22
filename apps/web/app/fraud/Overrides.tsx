'use client';
import { useEffect, useState } from 'react';
import { apiFetch, getErrorMessage } from '../../lib/api';
export type Option = { id: string; name: string };
type Value = string | number | boolean | null;
type Data = {
  version: number;
  overrides: Record<string, Value>;
  inherited: Record<string, Value>;
  agency_version: number;
};
const labels: Record<string, string> = {
  mode: 'Assessment mode',
  hold_score: 'Hold score',
  burst_clicks: 'IP burst clicks',
  burst_seconds: 'IP burst window (seconds)',
  min_latency_seconds: 'Minimum latency (seconds)',
  max_latency_hours: 'Maximum latency (hours)',
  cvr_min_clicks: 'CVR minimum sample',
  cvr_percent: 'CVR threshold (%)',
  cvr_window_hours: 'CVR window (hours)',
  max_conversions_per_click: 'Conversions per click/event',
  block_automated_clicks: 'Block automated clicks',
};
export function Overrides({
  offers,
  publishers,
  canWrite,
}: {
  offers: Option[];
  publishers: Option[];
  canWrite: boolean;
}) {
  const [kind, setKind] = useState<'offers' | 'publishers'>('offers'),
    [id, setId] = useState(''),
    [data, setData] = useState<Data>(),
    [form, setForm] = useState<Record<string, Value>>({}),
    [error, setError] = useState(''),
    [message, setMessage] = useState(''),
    [busy, setBusy] = useState(false);
  const path = '/fraud/overrides/' + kind + '/' + id;
  useEffect(() => {
    let live = true;
    setData(undefined);
    setError('');
    setMessage('');
    if (id)
      apiFetch<Data>(path)
        .then((next) => {
          if (live) {
            setData(next);
            setForm(next.overrides);
          }
        })
        .catch((e) => {
          if (live) setError(getErrorMessage(e));
        });
    return () => {
      live = false;
    };
  }, [id, path]);
  async function save(overrides: Record<string, Value>) {
    if (!data) return;
    setBusy(true);
    setError('');
    try {
      const next = await apiFetch<Data>(path, {
        method: 'PATCH',
        body: JSON.stringify({ version: data.version, overrides }),
      });
      setData(next);
      setForm(next.overrides);
      setMessage('Overrides saved. Existing assessments are unchanged.');
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <article className="panel fraudPanel">
      <header>
        <h2>Offer and publisher overrides</h2>
        {data && (
          <span>
            Revision {data.version} · agency revision {data.agency_version}
          </span>
        )}
      </header>
      <p>
        Agency defaults apply first, then publisher overrides, then offer
        overrides. Enable only the fields you want to replace. Offer settings
        take precedence for its assignments.
      </p>
      <div className="fraudFields">
        <label>
          Override scope
          <select
            className="text-input"
            aria-label="Override scope"
            value={kind}
            disabled={busy}
            onChange={(e) => {
              setKind(e.target.value as typeof kind);
              setId('');
            }}
          >
            <option value="offers">Offer</option>
            <option value="publishers">Publisher</option>
          </select>
        </label>
        <label>
          Policy target
          <select
            className="text-input"
            aria-label="Policy target"
            value={id}
            disabled={busy}
            onChange={(e) => setId(e.target.value)}
          >
            <option value="">
              Select a {kind === 'offers' ? 'campaign' : 'publisher'}
            </option>
            {(kind === 'offers' ? offers : publishers).map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
        </label>
      </div>
      {error && <p role="alert">{error}</p>}
      <p role="status">{message}</p>
      {data && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void save(form);
          }}
        >
          <fieldset disabled={busy || !canWrite}>
            <div className="overrideGrid">
              {Object.entries(data.inherited).map(([key, inherited]) => {
                const enabled = Object.hasOwn(form, key),
                  value = enabled ? form[key] : inherited;
                return (
                  <div className="overrideRow" key={key}>
                    <label className="fraudCheck">
                      <input
                        type="checkbox"
                        aria-label={'Override ' + labels[key]}
                        checked={enabled}
                        onChange={(e) => {
                          const next = { ...form };
                          if (e.target.checked) next[key] = inherited;
                          else delete next[key];
                          setForm(next);
                        }}
                      />
                      {labels[key]}
                    </label>
                    <small>
                      Agency default ·{' '}
                      {inherited === null ? 'Disabled' : String(inherited)}
                    </small>
                    {key === 'mode' ? (
                      <select
                        className="text-input"
                        aria-label={labels[key] + ' override'}
                        disabled={!enabled}
                        value={String(value)}
                        onChange={(e) =>
                          setForm({ ...form, [key]: e.target.value })
                        }
                      >
                        <option value="review">Review and hold</option>
                        <option value="monitor">Monitor only</option>
                      </select>
                    ) : typeof inherited === 'boolean' ? (
                      <label className="fraudCheck">
                        <input
                          type="checkbox"
                          aria-label={labels[key] + ' value'}
                          disabled={!enabled}
                          checked={!!value}
                          onChange={(e) =>
                            setForm({ ...form, [key]: e.target.checked })
                          }
                        />
                        Enabled
                      </label>
                    ) : (
                      <input
                        className="text-input"
                        aria-label={labels[key] + ' override'}
                        type="number"
                        step={key === 'cvr_percent' ? 'any' : 1}
                        disabled={!enabled}
                        required={
                          enabled &&
                          ![
                            'max_latency_hours',
                            'max_conversions_per_click',
                          ].includes(key)
                        }
                        value={value === null ? '' : String(value)}
                        placeholder="Blank disables this check"
                        onChange={(e) =>
                          setForm({
                            ...form,
                            [key]:
                              e.target.value === ''
                                ? null
                                : Number(e.target.value),
                          })
                        }
                      />
                    )}
                  </div>
                );
              })}
            </div>
            {canWrite && (
              <div className="fraudToolbar">
                <button className="button button--primary">
                  Save overrides
                </button>
                <button
                  className="button"
                  type="button"
                  onClick={() => void save({})}
                >
                  Remove target overrides
                </button>
              </div>
            )}
          </fieldset>
        </form>
      )}
    </article>
  );
}
