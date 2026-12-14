'use client';

import Link from 'next/link';
import { useContext, useState, useEffect } from 'react';
import {
  ArrowUpRight,
  CalendarDays,
  CheckCheck,
  MousePointerClick,
  Percent,
  Target,
  RefreshCw,
  Radio,
  Tags,
  Megaphone,
  Link2,
  ChevronRight,
  ChartNoAxesCombined,
} from 'lucide-react';
import type {
  TrafficReportResponse,
  ConversionReportResponse,
} from '@meridian/contracts';
import { WorkspaceContext } from '../../components/AppShell';
import { apiFetch, getErrorMessage } from '../../lib/api';
import './dashboard.css';

const actions = [
  { label: 'Advertisers', href: '/advertisers', Icon: Megaphone },
  { label: 'Publishers', href: '/publishers', Icon: Radio },
  { label: 'Offers', href: '/offers', Icon: Tags },
  { label: 'Assignments', href: '/offer-assignments', Icon: Link2 },
];
const metrics = [
  { key: 'clicks', label: 'Total clicks', Icon: MousePointerClick },
  { key: 'received', label: 'Conversions received', Icon: Target },
  { key: 'finalized', label: 'Finalized conversions', Icon: CheckCheck },
  { key: 'rate', label: 'Conversion rate', Icon: Percent },
] as const;
type Metric = (typeof metrics)[number]['key'];
const dateLabel = (day: string) =>
  new Date(day).toLocaleDateString('en-US', {
    timeZone: 'UTC',
    month: 'short',
    day: 'numeric',
  });
const format = (value: number, key: Metric) =>
  key === 'rate' ? value.toFixed(2) + '%' : value.toLocaleString('en-US');
const rate = (finalized: number, clicks: number) =>
  clicks ? (100 * finalized) / clicks : 0;

async function loadDays(count: number) {
  const now = Date.now();
  const days = Array.from({ length: count }, (_, i) =>
    new Date(now - (count - 1 - i) * 86400000).toISOString().slice(0, 10)
  );
  const query = new URLSearchParams({
    start_date: days[0],
    end_date: days[count - 1],
    dimension: 'none',
    bucket: 'day',
    page_size: '100',
  });
  const [traffic, conversions] = await Promise.all([
    apiFetch<TrafficReportResponse>('/reports/traffic?' + query),
    apiFetch<ConversionReportResponse>('/reports/conversions?' + query),
  ]);
  return days.map((day) => {
    const clicks =
      traffic.report.rows.find((r) => r.bucket_start.startsWith(day))
        ?.click_count ?? 0;
    const conversion = conversions.report.rows.find((r) =>
      r.bucket_start.startsWith(day)
    );
    const finalized = conversion?.finalized_conversion_count ?? 0;
    return {
      day,
      clicks,
      received: conversion?.received_conversion_count ?? 0,
      finalized,
      rate: rate(finalized, clicks),
    };
  });
}
type Days = Awaited<ReturnType<typeof loadDays>>;

export default function DashboardPage() {
  const { organization, status } = useContext(WorkspaceContext);
  if (status === 'loading') return <p role="status">Loading workspace…</p>;
  if (status === 'error')
    return (
      <p role="alert">
        Couldn’t load your workspace. <Link href="/login">Sign in again</Link>
      </p>
    );
  if (!organization?.organization)
    return (
      <Link href="/onboarding">
        Select an organization to open your dashboard
      </Link>
    );
  return <Overview key={organization.organization.id} />;
}

function Overview() {
  const [period, setPeriod] = useState(7);
  const [refresh, setRefresh] = useState(0);
  const [days, setDays] = useState<Days>([]);
  const [error, setError] = useState('');
  const [metric, setMetric] = useState<Metric>('clicks');
  const [expanded, setExpanded] = useState(false);
  useEffect(() => {
    let active = true;
    setDays([]);
    setError('');
    loadDays(period)
      .then((data) => {
        if (active) setDays(data);
      })
      .catch((e) => {
        if (active) setError(getErrorMessage(e));
      });
    return () => {
      active = false;
    };
  }, [period, refresh]);
  const total = days.reduce(
    (sum, d) => ({
      clicks: sum.clicks + d.clicks,
      received: sum.received + d.received,
      finalized: sum.finalized + d.finalized,
      rate: 0,
    }),
    { clicks: 0, received: 0, finalized: 0, rate: 0 }
  );
  total.rate = rate(total.finalized, total.clicks);
  const max = Math.max(0, ...days.map((d) => d[metric]));
  const ceiling =
    metric === 'rate'
      ? Math.max(100, max)
      : Math.max(4, Math.ceil(max / 4) * 4);
  const label = metrics.find((m) => m.key === metric)?.label;
  return (
    <section className="overview">
      <div className="overviewHeading">
        <div>
          <h2>Performance overview</h2>
          <span>
            {days.length
              ? dateLabel(days[0].day) +
                ' – ' +
                dateLabel(days[days.length - 1].day) +
                ' · UTC'
              : 'Agency activity · UTC'}
          </span>
        </div>
        <div className="rangeControls">
          <label>
            <CalendarDays size={16} />
            <select
              aria-label="Reporting period"
              value={period}
              onChange={(e) => {
                setPeriod(Number(e.target.value));
                setExpanded(false);
              }}
            >
              {[7, 14, 30].map((n) => (
                <option key={n} value={n}>
                  Last {n} days
                </option>
              ))}
            </select>
          </label>
          <button
            title="Refresh data"
            aria-label="Refresh data"
            onClick={() => setRefresh((n) => n + 1)}
          >
            <RefreshCw size={16} />
          </button>
        </div>
      </div>
      {error ? (
        <p role="alert" className="dashPanel">
          {error}{' '}
          <button onClick={() => setRefresh((n) => n + 1)}>Retry</button>
        </p>
      ) : !days.length ? (
        <p role="status">Loading reports…</p>
      ) : (
        <>
          <div className="metrics">
            {metrics.map(({ key, label, Icon }) => (
              <button
                key={key}
                className="dashPanel"
                aria-pressed={key === metric}
                onClick={() => setMetric(key)}
              >
                <span>
                  <Icon size={18} />
                </span>
                {label}
                <strong>{format(total[key], key)}</strong>
              </button>
            ))}
          </div>
          <div className="dashColumns">
            <article className="dashPanel trend">
              <header>
                <h3>Daily performance</h3>
                <span>{label}</span>
              </header>
              <div className="plot">
                {[4, 3, 2, 1, 0].map((i) => (
                  <div className="gridline" key={i}>
                    <span>
                      {((ceiling * i) / 4).toLocaleString('en-US', {
                        maximumFractionDigits: 1,
                      })}
                      {metric === 'rate' ? '%' : ''}
                    </span>
                  </div>
                ))}
                <div className="bars">
                  {days.map((d, i) => (
                    <div
                      key={d.day}
                      className="barSlot"
                      tabIndex={0}
                      aria-label={
                        dateLabel(d.day) +
                        ' ' +
                        label +
                        ' ' +
                        format(d[metric], metric)
                      }
                    >
                      <div
                        className="bar"
                        style={{ height: (100 * d[metric]) / ceiling + '%' }}
                      />
                      <small>
                        {i % Math.ceil(period / 7) === 0
                          ? dateLabel(d.day)
                          : ''}
                      </small>
                      <b
                        style={{
                          left: i < period / 2 ? '0' : 'auto',
                          right: i < period / 2 ? 'auto' : '0',
                        }}
                      >
                        {dateLabel(d.day)} · {format(d[metric], metric)}
                      </b>
                    </div>
                  ))}
                </div>
                {!max && (
                  <div className="emptyPlot">
                    <ChartNoAxesCombined size={24} />
                    {metric === 'rate'
                      ? 'No finalized conversions per click'
                      : 'No ' + label?.toLowerCase() + ' in this period'}
                  </div>
                )}
              </div>
            </article>
            <aside className="dashPanel shortcuts">
              <header>
                <h3>Quick access</h3>
                <svg viewBox="0 0 160 80" aria-hidden="true">
                  {Array.from({ length: 19 }, (_, i) => (
                    <path
                      key={i}
                      d={`M0 ${62 + i * 3} Q50 ${-35 + i * 5} 90 ${30 + i * 3} T170 ${-24 + i * 5}`}
                    />
                  ))}
                </svg>
              </header>
              {actions.map(({ label, href, Icon }) => (
                <Link key={href} href={href}>
                  <Icon size={17} />
                  {label}
                  <ChevronRight size={15} />
                </Link>
              ))}
            </aside>
          </div>
          <article className="dashPanel breakdown">
            <header>
              <h3>Daily breakdown</h3>
              <Link href="/reports">
                View reports <ArrowUpRight size={15} />
              </Link>
            </header>
            <div className="tableScroll">
              <table>
                <thead>
                  <tr>
                    <th>Date (UTC)</th>
                    <th>Clicks</th>
                    <th>Received</th>
                    <th>Finalized</th>
                    <th>Conversion rate</th>
                  </tr>
                </thead>
                <tbody>
                  {[...days]
                    .reverse()
                    .slice(0, expanded ? period : 5)
                    .map((d) => (
                      <tr key={d.day}>
                        <td>{dateLabel(d.day)}</td>
                        {metrics.map((m) => (
                          <td key={m.key}>{format(d[m.key], m.key)}</td>
                        ))}
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
            <button onClick={() => setExpanded(!expanded)}>
              {expanded ? 'Show less' : 'Show all ' + period + ' days'}
            </button>
          </article>
        </>
      )}
    </section>
  );
}
