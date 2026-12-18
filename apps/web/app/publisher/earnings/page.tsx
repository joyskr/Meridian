'use client';
import Link from 'next/link';
import { Wallet, ArrowUpRight } from 'lucide-react';
import { Workspace, usePublisherData, LoadState, Refresh } from '../Workspace';
import { FinanceAccess, money } from '../FinanceAccess';
type Earnings = {
  currency: string;
  original_earnings: string;
  adjustments: string;
  net_earnings: string;
  confirmed_payments: string;
  balance: string;
  awaiting_approval: string;
  awaiting_payment: string;
  later_adjustments: string;
};
export default function Earnings() {
  return (
    <Workspace>
      {(user) => (
        <FinanceAccess user={user}>
          <EarningsPanel />
        </FinanceAccess>
      )}
    </Workspace>
  );
}
function EarningsPanel() {
  const { data, error, reload } = usePublisherData<Earnings>(
    '/publisher/earnings'
  );
  return (
    <>
      <div className="pubTop">
        <div>
          <h2>Your earnings</h2>
          <p>Lifetime approved activity and payment progress in USD.</p>
        </div>
        <Refresh reload={reload} />
      </div>
      {!data ? (
        <LoadState error={error} reload={reload} />
      ) : (
        <>
          <div className="pubStats">
            {Object.entries({
              'Approved earnings': data.original_earnings,
              Adjustments: data.adjustments,
              'Confirmed payments': data.confirmed_payments,
              'Net balance': data.balance,
            }).map(([label, value]) => (
              <div key={label}>
                <Wallet size={18} />
                <span>{label}</span>
                <strong>{money(value)}</strong>
              </div>
            ))}
          </div>
          <div className="pubBottom">
            <article>
              <h2>Payment progress</h2>
              <div className="pubRank">
                <span>Awaiting approval</span>
                <strong>{money(data.awaiting_approval)}</strong>
              </div>
              <div className="pubRank">
                <span>Awaiting payment</span>
                <strong>{money(data.awaiting_payment)}</strong>
              </div>
              <div className="pubRank">
                <span>Later corrections</span>
                <strong>{money(data.later_adjustments)}</strong>
              </div>
              <p>
                Later corrections are adjustments recorded after a payment was
                confirmed. A negative balance represents a credit to be
                reconciled with your agency.
              </p>
            </article>
            <article>
              <h2>Understand your balance</h2>
              <p>
                Current earnings after adjustments total{' '}
                {money(data.net_earnings)}. Your net balance is this amount less
                confirmed payments.
              </p>
              <p>
                Your agency confirms payments after completing its payment
                process. Approval, export and reconciliation each show progress
                before confirmation.
              </p>
              <Link className="pubAction" href="/publisher/payments">
                View payment history <ArrowUpRight size={16} />
              </Link>
            </article>
          </div>
        </>
      )}
    </>
  );
}
