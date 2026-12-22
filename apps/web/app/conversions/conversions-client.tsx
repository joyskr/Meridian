'use client';
import Papa from 'papaparse';
import { useState, useEffect, useRef, type FormEvent } from 'react';
import { ClipboardCheck, Search, Download, RefreshCw } from 'lucide-react';
import { Finance } from '../../components/Finance';
import { apiFetch, getApiBaseUrl, getErrorMessage } from '../../lib/api';
import type { CurrentOrganizationResponse } from '@meridian/contracts';
import './conversions.css';

type Conversion = {
  id: string;
  advertiser_id: string;
  offer_id: string | null;
  publisher_id: string | null;
  click_id: string | null;
  external_event_id: string | null;
  idempotency_key: string | null;
  event_type: string;
  status: string;
  rejection_reason: string | null;
  approval_status: string;
  verification_state: string;
  verification_result: { reason?: string; reference?: string } | null;
  verification_requirement: unknown;
  verification_payload: unknown;
  attribution_method: string | null;
  attribution_hours: number | null;
  advertiser_payout: string | null;
  publisher_payout: string | null;
  conversion_visible_to_publisher: boolean | null;
  postback_eligible: boolean | null;
  received_at: string;
  advertiser: string;
  publisher: string | null;
  offer: string | null;
};
type List = {
  conversions: Conversion[];
  more: boolean;
  counts: { status: string; approval_status: string; count: number }[];
};
type History = {
  history: {
    action: string;
    created_at: string;
    details: {
      metadata?: { reason?: string };
      before?: { approval_status?: string };
      after?: { approval_status?: string };
    };
  }[];
  deliveries: { state: string; attempts: number; http_status: number | null }[];
};
type Reconciled = {
  rows: {
    id: string | null;
    event_type: string | null;
    current: string | null;
    decision: 'approved' | 'rejected';
    reason: string;
    error: string | null;
  }[];
  valid: boolean;
};
const initial = {
  q: '',
  approval: 'all',
  verification: 'all',
  status: 'all',
  advertiser_id: '',
  publisher_id: '',
  offer_id: '',
  event_type: '',
  from: '',
  to: '',
};
const human = (s: string) => s.replaceAll('_', ' ');
export function ConversionsClient() {
  const detailEpoch = useRef(0);
  const [organization, setOrganization] =
      useState<CurrentOrganizationResponse>(),
    [draft, setDraft] = useState(initial),
    [filters, setFilters] = useState(initial),
    [page, setPage] = useState(0),
    [data, setData] = useState<List>(),
    [selected, setSelected] = useState<string[]>([]),
    [detail, setDetail] = useState<Conversion>(),
    [history, setHistory] = useState<History>(),
    [reason, setReason] = useState(''),
    [busy, setBusy] = useState(false),
    [loading, setLoading] = useState(true),
    [error, setError] = useState(''),
    [message, setMessage] = useState(''),
    [revision, setRevision] = useState(0),
    [reconciled, setReconciled] = useState<Reconciled>();
  const [options, setOptions] = useState<{
    advertisers: { id: string; name: string }[];
    publishers: { id: string; name: string }[];
    offers: { id: string; name: string }[];
  }>({ advertisers: [], publishers: [], offers: [] });
  const params = new URLSearchParams(
    Object.fromEntries(Object.entries(filters).filter(([, v]) => v))
  );
  const query = params.toString();
  const role = organization?.membership?.role,
    manage = role === 'owner' || role === 'admin';
  useEffect(() => {
    let live = true;
    setLoading(true);
    setError('');
    setData(undefined);
    setSelected([]);
    setDetail(undefined);
    setHistory(undefined);
    detailEpoch.current++;
    async function load() {
      try {
        const org = await apiFetch<CurrentOrganizationResponse>(
          '/organizations/current'
        );
        if (!live) return;
        setOrganization(org);
        if (!org.organization) return;
        const results = await Promise.all([
          apiFetch<List>('/conversion-management?' + query + '&page=' + page),
          apiFetch<{ advertisers: { id: string; name: string }[] }>(
            '/advertisers?status=all'
          ),
          apiFetch<{ publishers: { id: string; name: string }[] }>(
            '/publishers?status=all'
          ),
          apiFetch<{ offers: { id: string; name: string }[] }>(
            '/offers?status=all'
          ),
        ]);
        if (live) {
          setData(results[0]);
          setOptions({
            advertisers: results[1].advertisers,
            publishers: results[2].publishers,
            offers: results[3].offers,
          });
        }
      } catch (e) {
        if (live) setError(getErrorMessage(e));
      } finally {
        if (live) setLoading(false);
      }
    }
    void load();
    return () => {
      live = false;
    };
  }, [query, page, revision]);
  async function choose(row: Conversion) {
    const epoch = ++detailEpoch.current;
    setDetail(row);
    setHistory(undefined);
    setError('');
    try {
      const h = await apiFetch<History>(
        '/conversion-management/' + row.id + '/history'
      );
      if (epoch === detailEpoch.current) setHistory(h);
    } catch (e) {
      setError(getErrorMessage(e));
    }
  }
  async function decide(decision: 'approved' | 'rejected', ids = selected) {
    if (!reason.trim()) {
      setError('Enter a decision reason.');
      return;
    }
    if (!ids.length) return;
    if (
      !confirm(
        (decision === 'approved' ? 'Approve' : 'Reject') +
          ' ' +
          ids.length +
          ' conversion(s)? Queued callbacks follow approval. Previously delivered notifications require external reconciliation.'
      )
    )
      return;
    await run(
      () =>
        apiFetch('/conversion-management/decisions', {
          method: 'POST',
          body: JSON.stringify({
            items: ids.map((id) => ({ id, decision, reason })),
          }),
        }),
      'Conversion decisions saved.'
    );
  }
  async function run(work: () => Promise<unknown>, success: string) {
    setBusy(true);
    setError('');
    setMessage('');
    try {
      await work();
      setMessage(success);
      setRevision((r) => r + 1);
      setReconciled(undefined);
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  function apply(e: FormEvent) {
    e.preventDefault();
    setFilters({ ...draft });
    setPage(0);
  }
  async function download() {
    setBusy(true);
    setError('');
    try {
      const r = await fetch(
        getApiBaseUrl() + '/conversion-management?' + query + '&format=csv',
        { credentials: 'include', cache: 'no-store' }
      );
      if (!r.ok) {
        const body = await r.json();
        throw new Error(body.error?.message ?? 'Export failed');
      }
      const url = URL.createObjectURL(await r.blob()),
        a = document.createElement('a');
      a.href = url;
      a.download = 'agency-conversions.csv';
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  async function reconcile(file?: File) {
    if (!file) return;
    setError('');
    setReconciled(undefined);
    setBusy(true);
    try {
      if (file.size > 500000) throw new Error('Use a CSV file under 500 KB.');
      const parsed = Papa.parse<Record<string, string>>(await file.text(), {
        header: true,
        skipEmptyLines: 'greedy',
        transformHeader: (s) => s.trim(),
      });
      if (parsed.errors.length) throw new Error(parsed.errors[0].message);
      const allowed = [
        'id',
        'advertiser_id',
        'external_event_id',
        'decision',
        'reason',
      ];
      if (parsed.meta.fields?.some((k) => !allowed.includes(k)))
        throw new Error(
          'Use only id, advertiser_id, external_event_id, decision and reason columns.'
        );
      if (!parsed.data.length || parsed.data.length > 100)
        throw new Error('Use between 1 and 100 rows.');
      const records = parsed.data.map((row) =>
        Object.fromEntries(
          Object.entries(row)
            .map(([k, v]) => [k, v.trim()])
            .filter(([, v]) => v)
        )
      );
      setReconciled(
        await apiFetch<Reconciled>(
          '/conversion-management/reconciliation/preview',
          { method: 'POST', body: JSON.stringify({ records }) }
        )
      );
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  const count = (key: string) =>
    data?.counts
      .filter(
        (r) =>
          key === 'all' ||
          (r.status === 'finalized' && r.approval_status === key)
      )
      .reduce((sum, r) => sum + Number(r.count), 0) ?? 0;
  return (
    <Finance
      icon={ClipboardCheck}
      title="Conversions"
      description="Review incoming events, approve eligible conversions and reconcile advertiser records."
      error={error || null}
      needsOrg={!loading && !!organization && !organization.organization}
    >
      <div className="conversionToolbar">
        <button
          className="button"
          disabled={busy || loading}
          onClick={() => setRevision((r) => r + 1)}
        >
          <RefreshCw size={15} />
          Refresh
        </button>
        <button className="button" disabled={busy || !data} onClick={download}>
          <Download size={15} />
          Export filtered CSV
        </button>
      </div>
      <article className="panel">
        <form className="conversionFilters" onSubmit={apply}>
          <label>
            Search
            <input
              className="text-input"
              value={draft.q}
              maxLength={160}
              placeholder="Conversion, click or transaction ID"
              onChange={(e) => setDraft({ ...draft, q: e.target.value })}
            />
          </label>
          <label>
            Approval
            <select
              className="text-input"
              aria-label="Approval filter"
              value={draft.approval}
              onChange={(e) => setDraft({ ...draft, approval: e.target.value })}
            >
              {['all', 'pending', 'approved', 'rejected'].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          <label>
            Advertiser verification
            <select
              className="text-input"
              aria-label="Verification filter"
              value={draft.verification}
              onChange={(e) =>
                setDraft({ ...draft, verification: e.target.value })
              }
            >
              {[
                'all',
                'not_required',
                'pending',
                'verified',
                'rejected',
                'mismatch',
              ].map((value) => (
                <option key={value} value={value}>
                  {human(value)}
                </option>
              ))}
            </select>
          </label>
          <label>
            Intake status
            <select
              className="text-input"
              aria-label="Intake status"
              value={draft.status}
              onChange={(e) => setDraft({ ...draft, status: e.target.value })}
            >
              {['all', 'received', 'finalized', 'rejected'].map((v) => (
                <option key={v}>{v}</option>
              ))}
            </select>
          </label>
          {(['advertiser', 'publisher', 'offer'] as const).map((kind) => (
            <label key={kind}>
              {human(kind)}
              <select
                className="text-input"
                aria-label={kind + ' filter'}
                value={draft[(kind + '_id') as keyof typeof draft]}
                onChange={(e) =>
                  setDraft({ ...draft, [kind + '_id']: e.target.value })
                }
              >
                <option value="">All</option>
                {options[(kind + 's') as keyof typeof options].map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
            </label>
          ))}
          <label>
            Event code
            <input
              className="text-input"
              value={draft.event_type}
              onChange={(e) =>
                setDraft({ ...draft, event_type: e.target.value })
              }
            />
          </label>
          <label>
            From (UTC)
            <input
              className="text-input"
              type="date"
              value={draft.from}
              onChange={(e) => setDraft({ ...draft, from: e.target.value })}
            />
          </label>
          <label>
            To (UTC)
            <input
              className="text-input"
              type="date"
              value={draft.to}
              onChange={(e) => setDraft({ ...draft, to: e.target.value })}
            />
          </label>
          <button className="button button--primary">
            <Search size={16} />
            Apply filters
          </button>
        </form>
      </article>
      <p role="status">{loading ? 'Loading conversions…' : message}</p>
      {data && (
        <>
          <div className="conversionStats">
            {['all', 'pending', 'approved', 'rejected'].map((k) => (
              <div key={k}>
                <span>
                  {k === 'all' ? 'Matching events' : human(k) + ' conversions'}
                </span>
                <strong>{count(k)}</strong>
              </div>
            ))}
          </div>
          <article className="panel">
            <h2>Conversion activity</h2>
            {manage && (
              <div className="form-stack">
                <label>
                  Decision reason
                  <input
                    className="text-input"
                    maxLength={500}
                    value={reason}
                    onChange={(e) => setReason(e.target.value)}
                    placeholder="Record how you verified these orders"
                  />
                </label>
                <div className="form-actions">
                  <button
                    className="button button--primary"
                    disabled={busy || !selected.length}
                    onClick={() => void decide('approved')}
                  >
                    Approve selected ({selected.length})
                  </button>
                  <button
                    className="button"
                    disabled={busy || !selected.length}
                    onClick={() => void decide('rejected')}
                  >
                    Reject selected
                  </button>
                </div>
                <small>
                  Conversions reserved in payout batches are locked. Apply a
                  financial adjustment after a batch is committed.
                </small>
              </div>
            )}
            {!data.conversions.length ? (
              <p>No matching conversions.</p>
            ) : (
              <div className="conversionTable">
                <table>
                  <thead>
                    <tr>
                      {manage && <th>Select</th>}
                      <th>Conversion</th>
                      <th>Campaign</th>
                      <th>Intake</th>
                      <th>Approval</th>
                      <th>Publisher payout</th>
                      <th>Details</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.conversions.map((row) => (
                      <tr key={row.id}>
                        {manage && (
                          <td>
                            <input
                              type="checkbox"
                              aria-label={'Select ' + row.id}
                              disabled={busy || row.status !== 'finalized'}
                              checked={selected.includes(row.id)}
                              onChange={(e) =>
                                setSelected(
                                  e.target.checked
                                    ? [...selected, row.id]
                                    : selected.filter((id) => id !== row.id)
                                )
                              }
                            />
                          </td>
                        )}
                        <td>
                          <code>{row.id}</code>
                          <small>
                            {row.external_event_id ?? 'No transaction ID'}
                          </small>
                          <small>
                            {new Date(row.received_at).toLocaleString()}
                          </small>
                        </td>
                        <td>
                          {row.offer ?? 'Unresolved'}
                          <small>
                            {row.advertiser} ·{' '}
                            {row.publisher ?? 'Unresolved publisher'}
                          </small>
                        </td>
                        <td>
                          {row.status}
                          <small>
                            {row.rejection_reason
                              ? human(row.rejection_reason)
                              : row.event_type}
                          </small>
                        </td>
                        <td>
                          {row.status === 'finalized'
                            ? row.approval_status
                            : '—'}
                          {row.verification_state !== 'not_required' && (
                            <small>
                              Verification · {human(row.verification_state)}
                            </small>
                          )}
                        </td>
                        <td>
                          {row.publisher_payout == null
                            ? '—'
                            : 'USD ' + Number(row.publisher_payout).toFixed(2)}
                        </td>
                        <td>
                          <button
                            className="button"
                            disabled={busy}
                            onClick={() => void choose(row)}
                          >
                            Inspect
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
            {(page > 0 || data.more) && (
              <div className="conversionToolbar">
                <button
                  className="button"
                  disabled={!page || busy}
                  onClick={() => setPage(page - 1)}
                >
                  Previous
                </button>
                Page {page + 1}
                <button
                  className="button"
                  disabled={!data.more || busy}
                  onClick={() => setPage(page + 1)}
                >
                  Next
                </button>
              </div>
            )}
          </article>
        </>
      )}
      {detail && (
        <article className="panel">
          <h2>Conversion details</h2>
          <code>{detail.id}</code>
          <p>
            Click · {detail.click_id ?? 'Unresolved'} · Transaction ·{' '}
            {detail.external_event_id ?? 'Not supplied'}
          </p>
          <p>
            Attribution · {human(detail.attribution_method ?? 'legacy')} ·
            Window ·{' '}
            {detail.attribution_hours
              ? detail.attribution_hours + ' hours'
              : 'Unlimited'}
          </p>
          <p>
            Advertiser verification ·{' '}
            {human(detail.verification_state ?? 'not_required')}
            <small>
              {detail.verification_result?.reason
                ? human(detail.verification_result.reason)
                : 'No record matching required'}
              {detail.verification_result?.reference
                ? ' · ' + detail.verification_result.reference
                : ''}
            </small>
          </p>
          <p>
            Publisher visibility ·{' '}
            {detail.conversion_visible_to_publisher ? 'Selected' : 'Suppressed'}{' '}
            · Postback percentage ·{' '}
            {detail.postback_eligible ? 'Selected' : 'Suppressed'}
          </p>
          {manage && (
            <button
              className="button"
              disabled={busy}
              onClick={() =>
                void run(
                  () =>
                    apiFetch('/conversions/' + detail.id + '/reprocess', {
                      method: 'POST',
                    }),
                  'Conversion reprocessed.'
                )
              }
            >
              Reprocess using current configuration
            </button>
          )}
          <h3>Delivery history</h3>
          {history?.deliveries.length ? (
            history.deliveries.map((d, i) => (
              <p key={i}>
                {d.state} · {d.attempts} attempts · HTTP {d.http_status ?? '—'}
              </p>
            ))
          ) : (
            <p>No callback delivery recorded.</p>
          )}
          <h3>Approval and reconciliation history</h3>
          {history ? (
            history.history.length ? (
              history.history.map((h, i) => (
                <p key={i}>
                  {human(h.action)} · {new Date(h.created_at).toLocaleString()}
                  <small>
                    {h.details.before?.approval_status ?? ''} →{' '}
                    {h.details.after?.approval_status ?? ''} ·{' '}
                    {h.details.metadata?.reason ?? 'Agency operation recorded'}
                  </small>
                </p>
              ))
            ) : (
              <p>No manual decisions recorded.</p>
            )
          ) : (
            <p>Loading history…</p>
          )}
        </article>
      )}
      {manage && (
        <article className="panel">
          <h2>Advertiser reconciliation</h2>
          <p>
            Upload a CSV of existing conversions. Preview every match before
            applying decisions.
          </p>
          <small>
            Columns · id, decision, reason. To match advertiser transaction
            references, replace id with advertiser_id and external_event_id. Up
            to 100 rows.
          </small>
          <input
            aria-label="Reconciliation CSV"
            type="file"
            accept=".csv,text/csv"
            disabled={busy}
            onChange={(e) => {
              void reconcile(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
          {reconciled && (
            <>
              <div className="conversionTable">
                <table>
                  <thead>
                    <tr>
                      <th>Conversion</th>
                      <th>Current</th>
                      <th>Decision</th>
                      <th>Validation</th>
                    </tr>
                  </thead>
                  <tbody>
                    {reconciled.rows.map((r, i) => (
                      <tr key={i}>
                        <td>{r.id ?? 'Not matched'}</td>
                        <td>{r.current ?? '—'}</td>
                        <td>{r.decision}</td>
                        <td>{r.error ?? 'Ready'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              <button
                className="button button--primary"
                disabled={busy || !reconciled.valid}
                onClick={() => {
                  if (confirm('Apply the reviewed reconciliation decisions?'))
                    void run(
                      () =>
                        apiFetch('/conversion-management/decisions', {
                          method: 'POST',
                          body: JSON.stringify({
                            items: reconciled.rows.map((r) => ({
                              id: r.id,
                              decision: r.decision,
                              reason: r.reason,
                            })),
                          }),
                        }),
                      'Reconciliation decisions applied.'
                    );
                }}
              >
                Apply reconciliation
              </button>
            </>
          )}
        </article>
      )}
    </Finance>
  );
}
