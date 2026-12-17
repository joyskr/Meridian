'use client';
import { useState } from 'react';
import {
  Workspace,
  usePublisherData,
  LoadState,
  Refresh,
  type Identity,
} from '../Workspace';
type Order = {
  id: string;
  click_id: string;
  finalized_at: string;
  offer: string;
  event_type: string;
  payout?: string;
};
export default function Conversions() {
  return <Workspace>{(user) => <ConversionList user={user} />}</Workspace>;
}
function ConversionList({ user }: { user: Identity }) {
  if (!user.conversions)
    return (
      <article>
        <h2>Conversions</h2>
        <p>Your agency has disabled conversion access.</p>
      </article>
    );
  return <History />;
}
function History() {
  const [page, setPage] = useState(0);
  const { data, error, reload } = usePublisherData<{
    conversions: Order[];
    more: boolean;
  }>('/publisher/conversions?page=' + page);
  return (
    <article>
      <div className="pubTop">
        <div>
          <h2>Approved conversions</h2>
          <p>Approved activity from your assigned campaigns.</p>
        </div>
        <Refresh reload={reload} />
      </div>
      {!data ? (
        <LoadState error={error} reload={reload} />
      ) : (
        <>
          {!data.conversions.length && <p>No approved conversions yet.</p>}
          {data.conversions.map((order) => (
            <details key={order.id}>
              <summary>
                <span>
                  <strong>{order.offer}</strong>
                  <small>
                    {order.event_type} ·{' '}
                    {new Date(order.finalized_at).toLocaleString()}
                  </small>
                </span>
                {order.payout !== undefined && <b>USD {order.payout}</b>}
              </summary>
              <dl>
                <dt>Conversion ID</dt>
                <dd>{order.id}</dd>
                <dt>Click ID</dt>
                <dd>{order.click_id}</dd>
              </dl>
            </details>
          ))}
          {(page > 0 || data.more) && (
            <footer>
              <button disabled={!page} onClick={() => setPage(page - 1)}>
                Previous
              </button>
              Page {page + 1}
              <button disabled={!data.more} onClick={() => setPage(page + 1)}>
                Next
              </button>
            </footer>
          )}
        </>
      )}
    </article>
  );
}
