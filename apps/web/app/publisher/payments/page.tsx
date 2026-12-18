'use client';
import { useState } from 'react';
import Link from 'next/link';
import { Workspace, usePublisherData, LoadState, Refresh } from '../Workspace';
import { FinanceAccess, money, statusLabels } from '../FinanceAccess';
export type Payment = {
  batch_id: string;
  status: string;
  created_at: string;
  conversion_count: number;
  currency: string;
  original_amount: string;
  adjustments: string;
  net_amount: string;
  confirmed_amount: string;
  balance: string;
  payment_date: string | null;
  confirmed_at: string | null;
};
export default function Payments() {
  return (
    <Workspace>
      {(user) => (
        <FinanceAccess user={user}>
          <PaymentList />
        </FinanceAccess>
      )}
    </Workspace>
  );
}
function PaymentList() {
  const [page, setPage] = useState(0),
    [status, setStatus] = useState('all');
  const { data, error, reload } = usePublisherData<{
    payments: Payment[];
    more: boolean;
  }>('/publisher/payments?page=' + page + '&status=' + status);
  return (
    <>
      <div className="pubTop">
        <div>
          <h2>Payment history</h2>
          <p>Track your earnings through approval and agency confirmation.</p>
        </div>
        <Refresh reload={reload} />
      </div>
      <label className="pubFinanceFilter">
        Payment status
        <select
          aria-label="Payment status"
          value={status}
          onChange={(e) => {
            setStatus(e.target.value);
            setPage(0);
          }}
        >
          <option value="all">All statuses</option>
          {Object.entries(statusLabels).map(([key, label]) => (
            <option key={key} value={key}>
              {label}
            </option>
          ))}
        </select>
      </label>
      {!data ? (
        <LoadState error={error} reload={reload} />
      ) : (
        <>
          {!data.payments.length ? (
            <article>
              <h2>No payment batches yet</h2>
              <p>
                Your agency will group approved earnings into payment batches.{' '}
                <Link href="/publisher/earnings">View your earnings</Link> while
                they are awaiting approval.
              </p>
            </article>
          ) : (
            <div className="pubOfferGrid">
              {data.payments.map((p) => (
                <article key={p.batch_id}>
                  <div className="pubTop">
                    <span
                      className={
                        'pubBadge ' +
                        (p.status === 'confirmed' ? '' : 'pubBadgeMuted')
                      }
                    >
                      {statusLabels[p.status]}
                    </span>
                    <small>{p.conversion_count} conversions</small>
                  </div>
                  <h2>{money(p.net_amount)}</h2>
                  <p>Current amount after adjustments</p>
                  <dl className="pubPaymentFacts">
                    <dt>Confirmed payments</dt>
                    <dd>{money(p.confirmed_amount)}</dd>
                    <dt>Balance</dt>
                    <dd>{money(p.balance)}</dd>
                    <dt>Payment date</dt>
                    <dd>{p.payment_date ?? 'Awaiting confirmation'}</dd>
                  </dl>
                  <small>Batch {p.batch_id}</small>
                  <Link
                    className="pubAction"
                    href={
                      '/publisher/payments/' + encodeURIComponent(p.batch_id)
                    }
                  >
                    View details and statement →
                  </Link>
                </article>
              ))}
            </div>
          )}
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
    </>
  );
}
