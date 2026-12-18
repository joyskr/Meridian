'use client';
import { useParams } from 'next/navigation';
import { useState } from 'react';
import Link from 'next/link';
import { Copy, Link2 } from 'lucide-react';
import {
  Workspace,
  usePublisherData,
  LoadState,
  Refresh,
} from '../../Workspace';
import type { Campaign } from '../page';
const keys = [
  'sub1',
  'sub2',
  'sub3',
  'sub4',
  'sub5',
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_content',
  'utm_term',
];
export default function Detail() {
  const { id } = useParams<{ id: string }>();
  return <Workspace>{() => <CampaignDetail id={id} />}</Workspace>;
}
function CampaignDetail({ id }: { id: string }) {
  const { data, error, reload } = usePublisherData<{ campaign: Campaign }>(
    '/publisher/offers/' + encodeURIComponent(id)
  );
  const [params, setParams] = useState<Record<string, string>>({}),
    [message, setMessage] = useState('');
  const query = new URLSearchParams(
    Object.fromEntries(Object.entries(params).filter(([, v]) => v))
  ).toString();
  const base = (process.env.NEXT_PUBLIC_API_BASE_URL || 'http://localhost:3001')
    .trim()
    .replace(/\/+$/, '');
  const link = data?.campaign.tracking_path
    ? base + data.campaign.tracking_path + (query ? '?' + query : '')
    : '';
  async function copy() {
    try {
      await navigator.clipboard.writeText(link);
      setMessage('Tracking link copied.');
    } catch {
      setMessage('Select the link below and copy it manually.');
    }
  }
  const c = data?.campaign;
  return (
    <>
      <Link href="/publisher/offers">← My offers</Link>
      {!c ? (
        <LoadState error={error} reload={reload} />
      ) : (
        <>
          <div className="pubTop">
            <div>
              <h1>{c.name}</h1>
              <p>Campaign {c.id}</p>
            </div>
            <Refresh reload={reload} />
          </div>
          <div className="pubCampaignGrid">
            <article>
              <h2>Campaign details</h2>
              <span
                className={'pubBadge ' + (c.available ? '' : 'pubBadgeMuted')}
              >
                {c.available ? 'Ready to promote' : 'Unavailable'}
              </span>
              {!c.available && (
                <p>
                  Assignment {c.assignment_status} · Offer {c.offer_status}.
                  Contact your agency for availability.
                </p>
              )}
              {c.description ? (
                <p className="pubText">{c.description}</p>
              ) : (
                <p>No campaign description supplied.</p>
              )}
              <h3>Your event payouts</h3>
              <ul className="pubEvents">
                {c.events.map((e) => (
                  <li key={e.code}>
                    <span>
                      {e.name}
                      <small>{e.code}</small>
                    </span>
                    {e.payout !== undefined && <strong>USD {e.payout}</strong>}
                  </li>
                ))}
              </ul>
              <h3>Schedule</h3>
              <p>
                {c.start_at
                  ? new Date(c.start_at).toLocaleString()
                  : 'No start date'}{' '}
                →{' '}
                {c.end_at ? new Date(c.end_at).toLocaleString() : 'No end date'}
              </p>
              <h3>Campaign terms</h3>
              <p className="pubText">
                {c.terms || 'Contact your agency for terms.'}
              </p>
              {c.targeting && (
                <>
                  <h3>Campaign targeting</h3>
                  <dl>
                    {Object.entries(c.targeting).map(([key, values]) => (
                      <div key={key}>
                        <dt>{key.replaceAll('_', ' ')}</dt>
                        <dd>
                          {values.length ? values.join(', ') : 'Unrestricted'}
                        </dd>
                      </div>
                    ))}
                  </dl>
                  <p>
                    Attribution window ·{' '}
                    {c.attribution_hours
                      ? c.attribution_hours + ' hours'
                      : 'No configured limit'}
                  </p>
                </>
              )}
              <h3>Traffic restrictions</h3>
              <p className="pubText">
                {c.traffic_restrictions ||
                  'Contact your agency before sending a new traffic source.'}
              </p>
            </article>
            <article>
              <h2>
                <Link2 size={20} />
                Tracking link
              </h2>
              {!c.available ? (
                <p>
                  Tracking links are unavailable until your agency activates the
                  campaign.
                </p>
              ) : (
                <>
                  <p>
                    Add identifiers to distinguish placements and traffic
                    sources.
                  </p>
                  <label className="pubLink">
                    Your tracking URL
                    <textarea
                      aria-label="Your tracking URL"
                      readOnly
                      value={link}
                      onFocus={(e) => e.target.select()}
                      rows={4}
                    />
                  </label>
                  <button onClick={copy}>
                    <Copy size={16} />
                    Copy tracking link
                  </button>
                  <p role="status">{message}</p>
                  <details>
                    <summary>Sub IDs and campaign parameters</summary>
                    <div className="pubParams">
                      {keys.map((k) => (
                        <label key={k}>
                          {k}
                          <input
                            maxLength={255}
                            value={params[k] ?? ''}
                            placeholder={
                              k === 'sub1'
                                ? 'Placement or partner reference'
                                : ''
                            }
                            onChange={(e) => {
                              setParams({ ...params, [k]: e.target.value });
                              setMessage('');
                            }}
                          />
                        </label>
                      ))}
                    </div>
                  </details>
                  <small>Opening this link records a real click.</small>
                </>
              )}
            </article>
          </div>
        </>
      )}
    </>
  );
}
