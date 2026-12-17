'use client';
import { useState } from 'react';
import Link from 'next/link';
import { MousePointer2, TrendingUp, Wallet, Target } from 'lucide-react';
import {
  Workspace,
  usePublisherData,
  LoadState,
  Refresh,
  type Identity,
} from './Workspace';
type Day = {
  date: string;
  clicks: number;
  conversions?: number;
  earnings?: string;
};
type Dashboard = {
  days: number;
  metrics: {
    clicks: number;
    conversions?: number;
    conversion_rate?: number;
    earnings?: string;
    epc?: string;
  };
  trend: Day[];
  top_offers: {
    id: string;
    name: string;
    conversions: number;
    earnings?: string;
  }[];
};
export default function Home() {
  return <Workspace>{(user) => <Dashboard user={user} />}</Workspace>;
}
function Dashboard({ user }: { user: Identity }) {
  const [days, setDays] = useState(30);
  const { data, error, reload } = usePublisherData<Dashboard>(
    '/publisher/dashboard?days=' + days
  );
  const [selected, setSelected] = useState<string>();
  const m = data?.metrics;
  const max = Math.max(
    1,
    ...(data?.trend.flatMap((d) => [d.clicks, d.conversions ?? 0]) ?? [])
  );
  const inspected = data?.trend.find((d) => d.date === selected);
  const amount = (value: string) =>
    new Intl.NumberFormat('en-US', {
      style: 'currency',
      currency: 'USD',
    }).format(Number(value));
  return (
    <>
      <div className="pubTop">
        <div>
          <h2>Performance overview</h2>
          <p>Your traffic and approved conversions, by UTC day.</p>
        </div>
        <div className="pubControls">
          <label>
            Period
            <select
              value={days}
              onChange={(e) => {
                setDays(Number(e.target.value));
                setSelected(undefined);
              }}
            >
              {[7, 30, 90].map((n) => (
                <option key={n} value={n}>
                  Last {n} days
                </option>
              ))}
            </select>
          </label>
          <Refresh reload={reload} />
        </div>
      </div>
      {!data ? (
        <LoadState error={error} reload={reload} />
      ) : (
        <>
          <div className="pubStats">
            <div>
              <MousePointer2 size={19} />
              <span>Total clicks</span>
              <strong>{m?.clicks.toLocaleString()}</strong>
              <small>Includes repeat clicks</small>
            </div>
            {m?.conversions !== undefined && (
              <>
                <div>
                  <Target size={19} />
                  <span>Approved conversions</span>
                  <strong>{m.conversions.toLocaleString()}</strong>
                  <small>{m.conversion_rate}% conversion rate</small>
                </div>
              </>
            )}
            {m?.earnings !== undefined && (
              <>
                <div>
                  <Wallet size={19} />
                  <span>Approved earnings</span>
                  <strong>{amount(m.earnings)}</strong>
                  <small>USD · before payment</small>
                </div>
                <div>
                  <TrendingUp size={19} />
                  <span>Earnings per click</span>
                  <strong>${m.epc}</strong>
                  <small>USD per tracked click</small>
                </div>
              </>
            )}
          </div>
          {!user.conversions && (
            <p>
              Your agency has disabled conversion access. Click totals remain
              available.
            </p>
          )}
          <article className="pubTrend">
            <div className="pubTop">
              <h2>Daily performance</h2>
              <span className="pubLegend">
                <i />
                Clicks{' '}
                {user.conversions && (
                  <>
                    <i />
                    Approved conversions
                  </>
                )}
              </span>
            </div>
            <svg
              preserveAspectRatio="none"
              viewBox={'0 0 ' + days * 14 + ' 125'}
              role="img"
              aria-label="Daily clicks and approved conversions"
            >
              <line x1="0" y1="120" x2={days * 14} y2="120" stroke="#d4dfe6" />
              {data.trend.map((d, i) => (
                <g
                  key={d.date}
                  tabIndex={0}
                  role="button"
                  aria-label={
                    d.date +
                    ' · ' +
                    d.clicks +
                    ' clicks' +
                    (d.conversions !== undefined
                      ? ' · ' + d.conversions + ' approved conversions'
                      : '')
                  }
                  onFocus={() => setSelected(d.date)}
                  onMouseEnter={() => setSelected(d.date)}
                  onClick={() => setSelected(d.date)}
                >
                  <title>
                    {d.date +
                      ' · ' +
                      d.clicks +
                      ' clicks' +
                      (d.conversions !== undefined
                        ? ' · ' + d.conversions + ' approved'
                        : '')}
                  </title>
                  <rect
                    x={i * 14}
                    width="14"
                    y="0"
                    height="125"
                    fill={selected === d.date ? '#e2eee9' : 'transparent'}
                  />
                  <rect
                    x={i * 14 + 2}
                    width="6"
                    y={120 - (d.clicks / max) * 108}
                    height={(d.clicks / max) * 108}
                    fill="#247b70"
                    rx="1"
                  />
                  {d.conversions !== undefined && (
                    <rect
                      x={i * 14 + 8}
                      width="4"
                      y={120 - (d.conversions / max) * 108}
                      height={(d.conversions / max) * 108}
                      fill="#8ba4d7"
                      rx="1"
                    />
                  )}
                </g>
              ))}
            </svg>
            <div className="pubChartDates">
              <small>{data.trend[0]?.date}</small>
              <small>{data.trend.at(-1)?.date}</small>
            </div>
            <p role="status">
              {inspected
                ? inspected.date +
                  ' · ' +
                  inspected.clicks +
                  ' clicks' +
                  (inspected.conversions !== undefined
                    ? ' · ' + inspected.conversions + ' approved conversions'
                    : '') +
                  (inspected.earnings !== undefined
                    ? ' · ' + amount(inspected.earnings)
                    : '')
                : 'Choose a day to view its totals.'}
            </p>
          </article>
          <div className="pubBottom">
            <article>
              <div className="pubTop">
                <h2>Top offers</h2>
                <Link href="/publisher/offers">My offers →</Link>
              </div>
              {!user.conversions ? (
                <p>Conversion access is disabled.</p>
              ) : !data.top_offers.length ? (
                <p>No approved conversions in this period.</p>
              ) : (
                data.top_offers.map((o) => (
                  <div className="pubRank" key={o.id}>
                    <strong>{o.name}</strong>
                    <span>
                      {o.conversions} approved
                      {o.earnings !== undefined
                        ? ' · ' + amount(o.earnings)
                        : ''}
                    </span>
                  </div>
                ))
              )}
            </article>
            <article>
              <h2>Start your next campaign</h2>
              <p>
                Explore your assigned offers, review the campaign terms and
                build a tracking link for your traffic.
              </p>
              <Link className="pubAction" href="/publisher/offers">
                Explore my offers →
              </Link>
              <small>Need help? Contact {user.agency}.</small>
            </article>
          </div>
        </>
      )}
    </>
  );
}
