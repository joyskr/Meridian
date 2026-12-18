'use client';
import { useState } from 'react';
import { useParams } from 'next/navigation';
import Link from 'next/link';
import {
  Workspace,
  usePublisherData,
  LoadState,
  Refresh,
  type Identity,
} from '../../Workspace';
import {
  FinanceAccess,
  money,
  statusLabels,
  StatementDownload,
} from '../../FinanceAccess';
import type { Payment } from '../page';
type Line = {
  conversion_id: string;
  click_id: string;
  offer: string;
  event_type: string;
  finalized_at: string;
  original_amount: string;
  adjustments: string;
  net_amount: string;
  confirmed_amount: string;
  balance: string;
};
export default function Detail() {
  const { id } = useParams<{ id: string }>();
  return (
    <Workspace>
      {(user) => (
        <FinanceAccess user={user}>
          <PaymentDetail id={id} user={user} />
        </FinanceAccess>
      )}
    </Workspace>
  );
}
function PaymentDetail({ id, user }: { id: string; user: Identity }) {
  const [page, setPage] = useState(0);
  const { data, error, reload } = usePublisherData<{
    payment: Payment;
    lines: Line[];
    more: boolean;
  }>('/publisher/payments/' + encodeURIComponent(id) + '?page=' + page);
  const p = data?.payment;
  return (
    <>
      <Link href="/publisher/payments">← Payment history</Link>
      {!data || !p ? (
        <LoadState error={error} reload={reload} />
      ) : (
        <>
          <div className="pubTop">
            <div>
              <h1>Payment statement</h1>
              <p>Batch {id}</p>
            </div>
            <div className="pubControls">
              <Refresh reload={reload} />
              {user.export_reports && <StatementDownload batch={id} />}
            </div>
          </div>
          <article>
            <div className="pubTop">
              <span
                className={
                  'pubBadge ' +
                  (p.status === 'confirmed' ? '' : 'pubBadgeMuted')
                }
              >
                {statusLabels[p.status]}
              </span>
              <small>
                {p.conversion_count} approved conversion
                {p.conversion_count === 1 ? '' : 's'}
              </small>
            </div>
            <div className="pubStats pubStatementStats">
              {Object.entries({
                'Original earnings': p.original_amount,
                Adjustments: p.adjustments,
                'Current amount': p.net_amount,
                'Confirmed payments': p.confirmed_amount,
                Balance: p.balance,
              }).map(([label, value]) => (
                <div key={label}>
                  <span>{label}</span>
                  <strong>{money(value)}</strong>
                </div>
              ))}
            </div>
            <p>
              {p.payment_date
                ? 'Payment dated ' +
                  p.payment_date +
                  '. Confirmed by your agency on ' +
                  new Date(p.confirmed_at ?? '').toLocaleString() +
                  '.'
                : 'Your agency has not confirmed payment for this batch.'}
            </p>
            <small>
              Statements show current adjustments alongside the amount confirmed
              at payment time. Downloaded statements are snapshots at the time
              of download.
            </small>
          </article>
          <article className="pubStatementLines">
            <h2>Conversion breakdown</h2>
            <div
              className="pubTableWrap"
              tabIndex={0}
              role="region"
              aria-label="Statement rows"
            >
              <table>
                <thead>
                  <tr>
                    <th>Conversion</th>
                    <th>Offer and event</th>
                    <th>Original (USD)</th>
                    <th>Adjustments (USD)</th>
                    <th>Current (USD)</th>
                    <th>Confirmed (USD)</th>
                    <th>Balance (USD)</th>
                  </tr>
                </thead>
                <tbody>
                  {data.lines.map((r) => (
                    <tr key={r.conversion_id}>
                      <td>
                        <code>{r.conversion_id}</code>
                        <small>
                          {new Date(r.finalized_at).toLocaleString()}
                        </small>
                      </td>
                      <td>
                        {r.offer}
                        <small>{r.event_type}</small>
                      </td>
                      <td>{r.original_amount}</td>
                      <td>{r.adjustments}</td>
                      <td>{r.net_amount}</td>
                      <td>{r.confirmed_amount}</td>
                      <td>{r.balance}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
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
          </article>
        </>
      )}
    </>
  );
}
