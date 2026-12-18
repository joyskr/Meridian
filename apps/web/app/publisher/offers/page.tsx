'use client';
import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { Workspace, usePublisherData, LoadState, Refresh } from '../Workspace';
export type Campaign = {
  id: string;
  offer_id: string;
  name: string;
  assignment_status: string;
  offer_status: string;
  available: boolean;
  tracking_path?: string;
  events: { code: string; name: string; payout?: string }[];
  targeting?: {
    countries: string[];
    devices: string[];
    operating_systems: string[];
    allowed_sources: string[];
    blocked_sources: string[];
  };
  attribution_hours?: number | null;
  description?: string;
  terms?: string;
  traffic_restrictions?: string;
  start_at?: string;
  end_at?: string;
};
export default function Offers() {
  return <Workspace>{() => <OffersList />}</Workspace>;
}
function OffersList() {
  const [query, setQuery] = useState(''),
    [search, setSearch] = useState(''),
    [page, setPage] = useState(0);
  const { data, error, reload } = usePublisherData<{
    campaigns: Campaign[];
    more: boolean;
  }>('/publisher/offers?page=' + page + '&q=' + encodeURIComponent(query));
  function submit(e: FormEvent) {
    e.preventDefault();
    setQuery(search.trim());
    setPage(0);
  }
  return (
    <>
      <div className="pubTop">
        <div>
          <h2>My offers</h2>
          <p>Campaigns assigned to you by your agency.</p>
        </div>
        <Refresh reload={reload} />
      </div>
      <form className="pubSearch" onSubmit={submit}>
        <label>
          Search offers
          <input
            value={search}
            maxLength={120}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search by offer name"
          />
        </label>
        <button>Search</button>
      </form>
      {!data ? (
        <LoadState error={error} reload={reload} />
      ) : (
        <>
          {!data.campaigns.length ? (
            <article>
              <h2>No offers found</h2>
              <p>
                {query
                  ? 'Try another search.'
                  : 'Your agency will assign campaigns here when they are ready.'}
              </p>
            </article>
          ) : (
            <div className="pubOfferGrid">
              {data.campaigns.map((c) => (
                <article key={c.id}>
                  <div className="pubTop">
                    <span
                      className={
                        'pubBadge ' + (c.available ? '' : 'pubBadgeMuted')
                      }
                    >
                      {c.available ? 'Ready to promote' : 'Unavailable'}
                    </span>
                    <small>
                      {c.events.length} event{c.events.length === 1 ? '' : 's'}
                    </small>
                  </div>
                  <h2>{c.name}</h2>
                  <p>Campaign {c.id}</p>
                  <ul className="pubEvents">
                    {c.events.map((e) => (
                      <li key={e.code}>
                        <span>{e.name}</span>
                        {e.payout !== undefined && (
                          <strong>USD {e.payout}</strong>
                        )}
                      </li>
                    ))}
                  </ul>
                  <Link
                    className="pubAction"
                    href={'/publisher/offers/' + encodeURIComponent(c.id)}
                  >
                    View campaign →
                  </Link>
                </article>
              ))}
            </div>
          )}
          {(page > 0 || data.more) && (
            <footer>
              <button disabled={!page} onClick={() => setPage((n) => n - 1)}>
                Previous
              </button>
              Page {page + 1}
              <button
                disabled={!data.more}
                onClick={() => setPage((n) => n + 1)}
              >
                Next
              </button>
            </footer>
          )}
        </>
      )}
    </>
  );
}
