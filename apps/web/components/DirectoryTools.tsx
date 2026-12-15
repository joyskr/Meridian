'use client';
import Papa from 'papaparse';
import { useState } from 'react';
import { apiFetch, getErrorMessage } from '../lib/api';
import { fieldsFor, type Kind } from './Profiles';

export type Tools = {
  kind: Kind;
  admin: boolean;
  organizationId: string;
  refresh: () => Promise<void>;
};
export type DataRow = Record<string, unknown>;
const contacts = [
  'website_url',
  'primary_contact_name',
  'primary_contact_email',
  'notes',
];
const base = {
  Advertisers: [
    ...contacts,
    'billing_contact',
    'billing_email',
    'monthly_budget',
  ],
  Publishers: [...contacts, 'country', 'timezone'],
  Offers: [
    'advertiser_id',
    'tracking_slug',
    'category',
    'goal_type',
    'external_campaign_id',
    'external_source',
  ],
};
export const columnOptions = {
  Advertisers: [
    'country',
    'reference_id',
    'payment_terms',
    'legal_name',
    'monthly_budget',
    'tags',
  ],
  Publishers: [
    'country',
    'timezone',
    'vertical',
    'traffic_sources',
    'business_type',
    'payment_terms',
    'tags',
  ],
  Offers: [
    'category',
    'goal_type',
    'external_source',
    'external_campaign_id',
    'visibility',
    'test_offer',
    'tags',
  ],
};
export function human(key: string) {
  return key.replaceAll('_', ' ').replace(/^./, (c) => c.toUpperCase());
}
function download(name: string, headers: string[], rows: DataRow[]) {
  const csv = Papa.unparse(
    [headers, ...rows.map((row) => headers.map((h) => String(row[h] ?? '')))],
    { escapeFormulae: /^[\s]*[=+@-]|^[\t\r]/ }
  );
  const url = URL.createObjectURL(
    new Blob([csv], { type: 'text/csv;charset=utf-8' })
  );
  const a = document.createElement('a');
  a.href = url;
  a.download = name + '.csv';
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
type ImportRow = Record<string, string>;
export function DirectoryTools({
  tools,
  rows,
  canCreate,
  columns,
  setColumns,
  filter,
  setFilter,
  disabled,
}: {
  tools: Tools;
  rows: DataRow[];
  canCreate: boolean;
  columns: string[];
  setColumns: (v: string[]) => void;
  filter: string[];
  setFilter: (v: string[]) => void;
  disabled: boolean;
}) {
  const { kind, admin, organizationId, refresh } = tools;
  const [pending, setPending] = useState<ImportRow[]>([]);
  const [summary, setSummary] = useState('');
  const [working, setWorking] = useState(false);
  const [failures, setFailures] = useState<string[]>([]);
  const options = columnOptions[kind];
  const profileKeys = fieldsFor(kind, admin).map((f) => f[0]);
  const keys = ['name', ...base[kind], ...profileKeys];
  const headers =
    kind === 'Offers'
      ? [...keys, 'event_code', 'event_name', 'advertiser_payout']
      : keys;
  async function preview(file: File) {
    setPending([]);
    setSummary('');
    setFailures([]);
    try {
      if (file.size > 512000)
        throw new Error('Choose a CSV file under 500 KB.');
      const parsed = Papa.parse<ImportRow>(await file.text(), {
        header: true,
        delimiter: ',',
        skipEmptyLines: 'greedy',
        transformHeader: (h) => h.trim(),
        transform: (v) => v.trim(),
      });
      const names = parsed.meta.fields ?? [];
      if (parsed.errors.length) throw new Error(parsed.errors[0].message);
      if (!names.includes('name') || names.some((h) => !headers.includes(h)))
        throw new Error(
          'Use the template headers, including name. Remove unknown or duplicate columns.'
        );
      if (!parsed.data.length || parsed.data.length > 100)
        throw new Error('Upload between 1 and 100 records.');
      setPending(parsed.data);
    } catch (e) {
      setSummary(getErrorMessage(e));
    }
  }
  async function submit() {
    setWorking(true);
    const failed: string[] = [];
    try {
      for (const [i, row] of pending.entries()) {
        try {
          if (!row.name) throw new Error('Name is required');
          const payload: DataRow = {
            name: row.name,
            profile: Object.fromEntries(
              profileKeys.filter((k) => row[k]).map((k) => [k, row[k]])
            ),
          };
          for (const key of base[kind]) if (row[key]) payload[key] = row[key];
          if (kind === 'Offers') {
            if (!row.advertiser_id)
              throw new Error('Advertiser ID is required');
            const { event_code, event_name, advertiser_payout } = row;
            payload.event_definitions =
              event_code || event_name || advertiser_payout
                ? [{ event_code, event_name, advertiser_payout }]
                : [];
          }
          await apiFetch('/' + kind.toLowerCase(), {
            method: 'POST',
            body: JSON.stringify({
              ...payload,
              expected_organization_id: organizationId,
            }),
          });
        } catch (e) {
          failed.push('Row ' + (i + 2) + ' · ' + getErrorMessage(e));
        }
      }
      setSummary(
        'Created ' +
          (pending.length - failed.length) +
          ' of ' +
          pending.length +
          ' records.'
      );
      setFailures(failed);
      setPending([]);
      if (failed.length < pending.length) await refresh();
    } finally {
      setWorking(false);
    }
  }
  return (
    <div className="directoryExtras">
      <details>
        <summary>
          Filters and columns {filter[1] ? '· Filter active' : ''}
        </summary>
        <div className="controls11">
          {['Filter by', 'Contains', 'Second column', 'Third column'].map(
            (label, i) => (
              <label className="form-field" key={label}>
                <span>{label}</span>
                {i === 1 ? (
                  <input
                    className="text-input"
                    type="search"
                    value={filter[1]}
                    onChange={(e) => setFilter([filter[0], e.target.value])}
                  />
                ) : (
                  <select
                    className="text-input"
                    value={i === 0 ? filter[0] : columns[i - 2]}
                    onChange={(e) =>
                      i === 0
                        ? setFilter([e.target.value, ''])
                        : setColumns(
                            columns.map((c, j) =>
                              j === i - 2 ? e.target.value : c
                            )
                          )
                    }
                  >
                    {i > 1 && <option value="">Default</option>}
                    {options.map((k) => (
                      <option
                        key={k}
                        value={k}
                        disabled={i > 1 && columns[3 - i] === k}
                      >
                        {human(k)}
                      </option>
                    ))}
                  </select>
                )}
              </label>
            )
          )}
          <button
            className="button"
            onClick={() => {
              setColumns(['', '']);
              setFilter(['tags', '']);
            }}
          >
            Reset
          </button>
        </div>
      </details>
      <details>
        <summary>CSV tools</summary>
        <div className="csv11">
          <p>
            Export matching directory profiles, including visible contact and
            private fields. Offer exports omit events and delivery settings.
          </p>
          <button
            className="button"
            disabled={!rows.length || disabled}
            onClick={() => download(kind, ['id', 'status', ...keys], rows)}
          >
            Export {rows.length} profiles
          </button>
          {canCreate && (
            <>
              <p>
                Import new records only, up to 100 per file. Each successful row
                is saved immediately.{' '}
                {kind === 'Offers'
                  ? 'Use the advertiser ID. Each draft can include one event.'
                  : ''}
              </p>
              <button
                className="button"
                onClick={() => download(kind + '-template', headers, [])}
              >
                Download template
              </button>
              <label className="form-field">
                <span>Choose CSV</span>
                <input
                  type="file"
                  accept=".csv,text/csv"
                  disabled={working || disabled}
                  onChange={(e) => {
                    const file = e.currentTarget.files?.[0];
                    if (file) void preview(file);
                    e.currentTarget.value = '';
                  }}
                />
              </label>
              {pending.length > 0 && (
                <>
                  <ol>
                    {pending.map((row, i) => (
                      <li key={i}>
                        {row.name || 'Missing name'} {row.advertiser_id}
                      </li>
                    ))}
                  </ol>
                  <button
                    className="button button--primary"
                    disabled={working || disabled}
                    onClick={submit}
                  >
                    {working
                      ? 'Importing…'
                      : 'Import ' + pending.length + ' records'}
                  </button>
                  <button
                    className="button"
                    disabled={working}
                    onClick={() => setPending([])}
                  >
                    Cancel
                  </button>
                </>
              )}
              <p role="status">{summary}</p>
              {failures.length > 0 && (
                <ul>
                  {failures.map((f) => (
                    <li key={f}>{f}</li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      </details>
    </div>
  );
}
