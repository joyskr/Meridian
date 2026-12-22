'use client';
import Papa from 'papaparse';
import { useEffect, useRef, useState } from 'react';
import { apiFetch, getErrorMessage } from '../../lib/api';
import type { Option } from './Overrides';
type Rule = {
  event_type: string;
  kind: 'event' | 'transaction' | 'video';
  min_amount: string | null;
  min_completion_percent: number;
};
type Rules = { version: number; events: Rule[] };
type Receipt = {
  external_event_id: string;
  event_type: string;
  click_id: string;
  decision: string;
  transaction_amount?: string | null;
  currency?: string;
  play_seconds?: number | null;
  video_seconds?: number | null;
};
type Preview = {
  rows: { record: Receipt; duplicate: boolean; error: string | null }[];
  valid: boolean;
};
type Upload = { reference: string; records: Receipt[] };
type SavedReceipt = Receipt & {
  id: string;
  reference: string;
  created_at: string;
};
export function Verification({
  offers,
  advertisers,
  canWrite,
}: {
  offers: Option[];
  advertisers: Option[];
  canWrite: boolean;
}) {
  const [offer, setOffer] = useState(''),
    [rules, setRules] = useState<Rules>(),
    [events, setEvents] = useState<
      { event_code: string; event_name: string }[]
    >([]),
    [advertiser, setAdvertiser] = useState(''),
    [reference, setReference] = useState(''),
    [preview, setPreview] = useState<Preview>(),
    [upload, setUpload] = useState<Upload>(),
    [records, setRecords] = useState<SavedReceipt[]>([]),
    [more, setMore] = useState(false),
    [page, setPage] = useState(0),
    [revision, setRevision] = useState(0),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [message, setMessage] = useState('');
  const epoch = useRef(0);
  useEffect(() => {
    let live = true;
    setRules(undefined);
    setEvents([]);
    setError('');
    if (offer)
      Promise.all([
        apiFetch<Rules>('/verification/offers/' + offer),
        apiFetch<{
          offer: {
            event_definitions: { event_code: string; event_name: string }[];
          };
        }>('/offers/' + offer),
      ])
        .then(([next, detail]) => {
          if (live) {
            setRules(next);
            setEvents(detail.offer.event_definitions);
          }
        })
        .catch((e) => {
          if (live) setError(getErrorMessage(e));
        });
    return () => {
      live = false;
    };
  }, [offer]);
  useEffect(() => {
    let live = true;
    epoch.current++;
    setPreview(undefined);
    setUpload(undefined);
    setRecords([]);
    if (advertiser)
      apiFetch<{ records: SavedReceipt[]; more: boolean }>(
        '/verification/advertisers/' + advertiser + '?page=' + page
      )
        .then((next) => {
          if (live) {
            setRecords(next.records);
            setMore(next.more);
          }
        })
        .catch((e) => {
          if (live) setError(getErrorMessage(e));
        });
    return () => {
      live = false;
    };
  }, [advertiser, page, revision]);
  async function saveRules() {
    if (!rules) return;
    setBusy(true);
    setError('');
    setMessage('');
    try {
      const next = await apiFetch<Rules>('/verification/offers/' + offer, {
        method: 'PATCH',
        body: JSON.stringify(rules),
      });
      setRules(next);
      setMessage('Verification rules saved for future conversions.');
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  function setRule(code: string, patch: Partial<Rule>) {
    if (!rules) return;
    setRules({
      ...rules,
      events: rules.events.map((rule) =>
        rule.event_type === code ? { ...rule, ...patch } : rule
      ),
    });
  }
  async function loadFile(file?: File) {
    if (!file || !advertiser) return;
    const requestEpoch = ++epoch.current;
    setError('');
    setMessage('');
    setPreview(undefined);
    setUpload(undefined);
    setBusy(true);
    try {
      if (!reference.trim())
        throw new Error(
          'Enter the advertiser report reference before previewing.'
        );
      if (file.size > 500000) throw new Error('Use a CSV file under 500 KB.');
      const parsed = Papa.parse<Record<string, string>>(await file.text(), {
        header: true,
        skipEmptyLines: 'greedy',
        transformHeader: (s) => s.trim(),
      });
      if (parsed.errors.length) throw new Error(parsed.errors[0].message);
      const allowed = [
        'external_event_id',
        'event_type',
        'click_id',
        'decision',
        'transaction_amount',
        'currency',
        'play_seconds',
        'video_seconds',
      ];
      if (parsed.meta.fields?.some((key) => !allowed.includes(key)))
        throw new Error('Use only the documented receipt columns.');
      if (!parsed.data.length || parsed.data.length > 100)
        throw new Error('Use between 1 and 100 records.');
      const rows = parsed.data.map((row) => {
        const record: Record<string, unknown> = {};
        for (const [key, input] of Object.entries(row)) {
          const value = input.trim();
          if (!value) continue;
          if (['play_seconds', 'video_seconds'].includes(key)) {
            if (!/^\d+$/.test(value) || !Number.isSafeInteger(Number(value)))
              throw new Error('Video duration fields must be whole seconds.');
            record[key] = Number(value);
          } else record[key] = value;
        }
        return record as Receipt;
      });
      const body = { reference: reference.trim(), records: rows };
      const result = await apiFetch<Preview>(
        '/verification/advertisers/' + advertiser + '/preview',
        { method: 'POST', body: JSON.stringify(body) }
      );
      if (epoch.current === requestEpoch) {
        setUpload(body);
        setPreview(result);
      }
    } catch (e) {
      if (epoch.current === requestEpoch) setError(getErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  async function apply() {
    if (!upload || !preview?.valid) return;
    if (
      !confirm(
        'Import these immutable advertiser records? Conflicting replacements are not allowed.'
      )
    )
      return;
    setBusy(true);
    setError('');
    try {
      const next = await apiFetch<{ imported: number; duplicates: number }>(
        '/verification/advertisers/' + advertiser + '/import',
        { method: 'POST', body: JSON.stringify(upload) }
      );
      setMessage(
        next.imported +
          ' advertiser records imported; ' +
          next.duplicates +
          ' existing records kept. Matching conversions were rechecked.'
      );
      setPreview(undefined);
      setUpload(undefined);
      setRevision((v) => v + 1);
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
          <h2>Advertiser event verification</h2>
          {rules && <span>Rule revision {rules.version}</span>}
        </header>
        <p>
          Require a matching advertiser record for selected events.
          Verification, business approval, fraud review and publisher percentage
          selection all remain independent gates. Existing conversions keep
          their original requirements.
        </p>
        <label>
          Verification offer
          <select
            className="text-input"
            aria-label="Verification offer"
            value={offer}
            disabled={busy}
            onChange={(e) => setOffer(e.target.value)}
          >
            <option value="">Select an offer</option>
            {offers.map((o) => (
              <option key={o.id} value={o.id}>
                {o.name}
              </option>
            ))}
          </select>
        </label>
        {rules && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void saveRules();
            }}
          >
            <fieldset disabled={busy || !canWrite}>
              {events.map((event) => {
                const rule = rules.events.find(
                  (r) => r.event_type === event.event_code
                );
                return (
                  <div className="verificationRule" key={event.event_code}>
                    <label className="fraudCheck">
                      <input
                        type="checkbox"
                        aria-label={
                          'Require verification for ' + event.event_code
                        }
                        checked={!!rule}
                        onChange={(e) =>
                          setRules({
                            ...rules,
                            events: e.target.checked
                              ? [
                                  ...rules.events,
                                  {
                                    event_type: event.event_code,
                                    kind: 'event',
                                    min_amount: null,
                                    min_completion_percent: 100,
                                  },
                                ]
                              : rules.events.filter(
                                  (r) => r.event_type !== event.event_code
                                ),
                          })
                        }
                      />
                      {event.event_name} · {event.event_code}
                    </label>
                    {rule && (
                      <div className="fraudFields">
                        <label>
                          Verification kind
                          <select
                            className="text-input"
                            aria-label={
                              'Verification kind for ' + event.event_code
                            }
                            value={rule.kind}
                            onChange={(e) =>
                              setRule(event.event_code, {
                                kind: e.target.value as Rule['kind'],
                              })
                            }
                          >
                            <option value="event">
                              Recorded event and click
                            </option>
                            <option value="transaction">
                              Transaction value (USD)
                            </option>
                            <option value="video">Video completion</option>
                          </select>
                        </label>
                        {rule.kind === 'transaction' && (
                          <label>
                            Minimum transaction amount (USD)
                            <input
                              className="text-input"
                              value={rule.min_amount ?? ''}
                              placeholder="Blank means no minimum"
                              onChange={(e) =>
                                setRule(event.event_code, {
                                  min_amount: e.target.value || null,
                                })
                              }
                            />
                          </label>
                        )}
                        {rule.kind === 'video' && (
                          <label>
                            Minimum completed (%)
                            <input
                              className="text-input"
                              type="number"
                              min={1}
                              max={100}
                              step="any"
                              required
                              value={rule.min_completion_percent}
                              onChange={(e) =>
                                setRule(event.event_code, {
                                  min_completion_percent: Number(
                                    e.target.value
                                  ),
                                })
                              }
                            />
                          </label>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
              {canWrite && (
                <button className="button button--primary">
                  Save verification rules
                </button>
              )}
            </fieldset>
          </form>
        )}
        <details>
          <summary>What the advertiser needs to send</summary>
          <p>
            Every required event needs external_event_id and click_id.
            Transaction postbacks also need transaction_amount and currency:
            USD. These are order values, not your commission payout. Video
            postbacks need play_seconds and video_seconds. Keep API keys or HMAC
            credentials on the advertiser’s server.
          </p>
          <p>
            Record matching uses evidence supplied by your agency. It does not
            independently attest that a payment or completed play happened. No
            external payment provider is queried.
          </p>
        </details>
      </article>
      <article className="panel fraudPanel">
        <h2>Advertiser record imports</h2>
        <p>
          Import a report received from the advertiser. Preview all matches
          first. Records are immutable; identical retries are safe. Conflicting
          values require reconciliation with the advertiser rather than
          overwriting evidence.
        </p>
        <div className="fraudFields">
          <label>
            Receipt advertiser
            <select
              className="text-input"
              aria-label="Receipt advertiser"
              value={advertiser}
              disabled={busy}
              onChange={(e) => {
                setAdvertiser(e.target.value);
                setPage(0);
                setMessage('');
              }}
            >
              <option value="">Select an advertiser</option>
              {advertisers.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                </option>
              ))}
            </select>
          </label>
          {canWrite && (
            <label>
              Advertiser report reference
              <input
                className="text-input"
                maxLength={160}
                value={reference}
                disabled={busy}
                placeholder="Report date or ledger reference"
                onChange={(e) => {
                  setReference(e.target.value);
                  setPreview(undefined);
                  setUpload(undefined);
                  epoch.current++;
                }}
              />
            </label>
          )}
        </div>
        {canWrite && advertiser && (
          <>
            <label>
              Advertiser receipts CSV
              <input
                aria-label="Advertiser receipts CSV"
                type="file"
                accept=".csv,text/csv"
                disabled={busy}
                onChange={(e) => {
                  void loadFile(e.target.files?.[0]);
                  e.target.value = '';
                }}
              />
            </label>
            <small>
              Required columns: external_event_id, event_type, click_id,
              decision (approved or rejected). Optional: transaction_amount,
              currency (USD), play_seconds, video_seconds. Up to 100 records.
            </small>
          </>
        )}
        {error && <p role="alert">{error}</p>}
        <p role="status">{message}</p>
        {preview && (
          <>
            <div className="fraudTable">
              <table>
                <thead>
                  <tr>
                    <th>Transaction</th>
                    <th>Event</th>
                    <th>Decision</th>
                    <th>Validation</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.rows.map((row, i) => (
                    <tr key={i}>
                      <td>{row.record.external_event_id}</td>
                      <td>{row.record.event_type}</td>
                      <td>{row.record.decision}</td>
                      <td>
                        {row.error ??
                          (row.duplicate ? 'Already imported' : 'Ready')}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button
              className="button button--primary"
              disabled={busy || !preview.valid}
              onClick={() => void apply()}
            >
              Import reviewed records
            </button>
          </>
        )}
        {advertiser && (
          <>
            <h3>Imported receipt history</h3>
            <div className="fraudTable">
              <table>
                <thead>
                  <tr>
                    <th>Transaction / event</th>
                    <th>Click</th>
                    <th>Decision</th>
                    <th>Recorded value</th>
                    <th>Report reference</th>
                  </tr>
                </thead>
                <tbody>
                  {records.map((record) => (
                    <tr key={record.id}>
                      <td>
                        {record.external_event_id}
                        <small>{record.event_type}</small>
                      </td>
                      <td>
                        <code>{record.click_id}</code>
                      </td>
                      <td>{record.decision}</td>
                      <td>
                        {record.transaction_amount != null
                          ? 'USD ' + record.transaction_amount
                          : record.video_seconds
                            ? record.play_seconds +
                              '/' +
                              record.video_seconds +
                              ' seconds'
                            : 'Event record'}
                      </td>
                      <td>{record.reference}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {!records.length && <p>No advertiser records imported.</p>}
            {(page > 0 || more) && (
              <div className="fraudToolbar">
                <button
                  className="button"
                  disabled={busy || page === 0}
                  onClick={() => setPage((p) => p - 1)}
                >
                  Previous receipts
                </button>
                <span>Page {page + 1}</span>
                <button
                  className="button"
                  disabled={busy || !more}
                  onClick={() => setPage((p) => p + 1)}
                >
                  Next receipts
                </button>
              </div>
            )}
          </>
        )}
      </article>
    </>
  );
}
