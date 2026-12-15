'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import {
  ArrowUpRight,
  ChevronRight,
  Plus,
  Search,
  X,
  SlidersHorizontal,
  Users,
  Radio,
  Megaphone,
  Tags,
  Link2,
  SearchX,
} from 'lucide-react';
import './directory.css';
import {
  DirectoryTools,
  human,
  type DataRow,
  type Tools,
} from './DirectoryTools';

const sections = {
  Members: {
    icon: Users,
    title: 'Team members',
    description: 'Review who has access and manage their roles.',
    columns: ['Member', 'Role', 'Account'],
    noun: 'member',
  },
  Advertisers: {
    icon: Megaphone,
    title: 'Advertiser directory',
    description: 'Manage the brands behind your offers and their contacts.',
    columns: ['Advertiser', 'Contact', 'Email'],
    noun: 'advertiser',
  },
  Publishers: {
    icon: Radio,
    title: 'Publisher network',
    description: 'Manage publishing partners, payout tiers and postbacks.',
    columns: ['Publisher', 'Contact email', 'Tier'],
    noun: 'publisher',
  },
  Offers: {
    icon: Tags,
    title: 'Offer catalog',
    description: 'Configure campaign events, payouts and availability.',
    columns: ['Offer', 'Advertiser', 'Events'],
    noun: 'offer',
  },
  Assignments: {
    icon: Link2,
    title: 'Offer assignments',
    description: 'Connect offers to publishers and manage tracking links.',
    columns: ['Offer', 'Publisher', 'Postback'],
    noun: 'assignment',
  },
};

export type Editor = 'create' | 'detail' | 'tiers' | null;
type Entry = {
  id: string;
  name: string;
  data?: DataRow;
  info: string;
  extra: string;
  keywords?: (string | null)[];
  status: string;
};
type Props = {
  tools?: Tools;
  section: keyof typeof sections;
  entries: Entry[];
  loading: boolean;
  busy: boolean;
  error: string | null;
  hasOrganization: boolean;
  restricted?: boolean;
  filter?: ReactNode;
  onSelect: (id: string) => void;
  editor: Editor;
  onEditor: (mode: Editor) => void;
  create?: ReactNode;
  detail: ReactNode;
  tiers?: ReactNode;
};

export function Directory({
  tools,
  section,
  entries,
  loading,
  busy,
  error,
  hasOrganization,
  restricted,
  filter,
  onSelect,
  editor,
  onEditor,
  create,
  detail,
  tiers,
}: Props) {
  const [query, setQuery] = useState('');
  const dialog = useRef<HTMLDialogElement>(null);
  const { icon: Icon, title, description, columns, noun } = sections[section];
  const [selected, setSelected] = useState(['', '']);
  const [advanced, setAdvanced] = useState(['tags', '']);
  const titles = columns.map((label, i) =>
    i && selected[i - 1] ? human(selected[i - 1]) : label
  );
  const matches = entries.filter(
    (row) =>
      (!advanced[1] ||
        String(row.data?.[advanced[0]] ?? '')
          .toLowerCase()
          .includes(advanced[1].trim().toLowerCase())) &&
      [
        row.id,
        row.name,
        row.info,
        row.extra,
        String(row.data?.tags ?? ''),
        ...(row.keywords ?? []),
      ].some((value) =>
        value?.toLowerCase().includes(query.trim().toLowerCase())
      )
  );
  useEffect(() => {
    const el = dialog.current;
    if (!el) return;
    if (editor) {
      el.showModal();
      el.scrollTop = 0;
    } else el.close();
  }, [editor]);
  const message = error ? (
    <p role="alert" className="error-banner">
      {error}
    </p>
  ) : null;
  return (
    <section className="directory">
      <header className="dir-head">
        <div>
          <h2>{title}</h2>
          <p>{description}</p>
        </div>
        <div className="dir-actions">
          {tiers && (
            <button
              className="button"
              disabled={busy || loading}
              onClick={() => onEditor('tiers')}
            >
              <SlidersHorizontal size={16} /> Tier settings
            </button>
          )}
          {create && (
            <button
              className="button button--primary"
              disabled={busy || loading}
              onClick={() => onEditor('create')}
            >
              <Plus size={17} /> New {noun}
            </button>
          )}
        </div>
      </header>
      {!editor && message}
      {!loading && !hasOrganization ? (
        <Link className="dir-card dir-link" href="/onboarding">
          Select an organization to continue <ArrowUpRight size={17} />
        </Link>
      ) : restricted && !loading ? (
        <p className="dir-card">
          Only owners and admins can view team members.
        </p>
      ) : (
        <div className="dir-card">
          <div className="dir-tools">
            <h3>
              {section}
              <span>{loading ? '…' : matches.length}</span>
            </h3>
            <label className="dir-search">
              <Search size={17} />
              <input
                type="search"
                aria-label={'Search ' + section.toLowerCase()}
                placeholder={'Search ' + section.toLowerCase()}
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </label>
            {filter}
          </div>
          {tools && (
            <DirectoryTools
              key={tools.organizationId}
              tools={tools}
              rows={matches.map((row) => row.data ?? {})}
              canCreate={!!create}
              disabled={busy || loading}
              columns={selected}
              setColumns={setSelected}
              filter={advanced}
              setFilter={setAdvanced}
            />
          )}
          <div className="dir-row dir-labels" aria-hidden="true">
            {titles.map((c) => (
              <span key={c}>{c}</span>
            ))}
            <span>Status</span>
          </div>
          {loading ? (
            <div className="dir-empty" role="status">
              Loading {section.toLowerCase()}…
            </div>
          ) : matches.length === 0 ? (
            <div className="dir-empty">
              <div className="dir-art">{query ? <SearchX /> : <Icon />}</div>
              <h3>
                {query
                  ? 'No matching results'
                  : 'No ' + section.toLowerCase() + ' to show'}
              </h3>
              <p>
                {query
                  ? 'Try another search term.'
                  : filter
                    ? 'Try a different status filter.'
                    : 'There are no records in this organization.'}
              </p>
              {query && (
                <button className="button" onClick={() => setQuery('')}>
                  Clear search
                </button>
              )}
            </div>
          ) : (
            matches.map((row, i) => (
              <button
                type="button"
                key={row.id}
                className="dir-row dir-entry"
                disabled={busy}
                onClick={() => onSelect(row.id)}
              >
                <strong>
                  <i aria-hidden="true" data-tone={i % 4}>
                    {row.name.charAt(0).toUpperCase()}
                  </i>
                  <span>{row.name}</span>
                </strong>
                {[row.info, row.extra]
                  .map((v, i) =>
                    selected[i] ? String(row.data?.[selected[i]] || '—') : v
                  )
                  .map((value, index) => (
                    <span
                      key={index}
                      className={value === '—' ? 'dir-missing' : undefined}
                    >
                      <span className="dir-caption">{titles[index + 1]}: </span>
                      {value}
                    </span>
                  ))}
                <span className="dir-status" data-status={row.status}>
                  {row.status}
                </span>
                <ChevronRight size={16} />
              </button>
            ))
          )}
        </div>
      )}
      <dialog
        ref={dialog}
        className="dir-drawer"
        aria-labelledby="drawer-title"
        onCancel={(e) => {
          e.preventDefault();
          if (!busy) onEditor(null);
        }}
      >
        <header>
          <i>
            <Icon size={19} />
          </i>
          <h3 id="drawer-title">
            {editor === 'tiers'
              ? 'Tier settings'
              : editor === 'create'
                ? 'New ' + noun
                : section === 'Members'
                  ? 'Member details'
                  : noun[0].toUpperCase() + noun.slice(1) + ' details'}
          </h3>
          <button
            aria-label="Close panel"
            disabled={busy}
            onClick={() => onEditor(null)}
          >
            <X size={19} />
          </button>
        </header>
        {message}
        {editor === 'create'
          ? create
          : editor === 'tiers'
            ? tiers
            : editor === 'detail'
              ? detail
              : null}
      </dialog>
    </section>
  );
}
