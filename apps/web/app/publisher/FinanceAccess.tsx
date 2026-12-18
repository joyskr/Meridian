'use client';
import { useState, type ReactNode } from 'react';
import { Download } from 'lucide-react';
import type { Identity } from './Workspace';
import { getApiBaseUrl, getErrorMessage } from '../../lib/api';
export const money = (value: string) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD' }).format(
    Number(value)
  );
export const financialAccess = (user: Identity) =>
  user.conversions && user.earnings && user.payments;
export const statusLabels: Record<string, string> = {
  draft: 'Awaiting approval',
  approved: 'Approved for payment',
  exported: 'Exported for processing',
  reconciled: 'Reconciled · awaiting confirmation',
  confirmed: 'Agency-confirmed',
};
export function FinanceAccess({
  user,
  children,
}: {
  user: Identity;
  children: ReactNode;
}) {
  return financialAccess(user) ? (
    children
  ) : (
    <article>
      <h2>Financial details unavailable</h2>
      <p>
        Contact your agency to enable access to earnings and payment history.
      </p>
    </article>
  );
}
export function StatementDownload({ batch }: { batch: string }) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  async function download() {
    setBusy(true);
    setError('');
    try {
      const response = await fetch(
        getApiBaseUrl() +
          '/publisher/payments/' +
          encodeURIComponent(batch) +
          '?format=csv',
        { credentials: 'include', cache: 'no-store' }
      );
      if (!response.ok) {
        const result = await response.json();
        throw new Error(result?.error?.message ?? 'Statement download failed');
      }
      const url = URL.createObjectURL(await response.blob()),
        link = document.createElement('a');
      link.href = url;
      link.download = 'publisher-statement-' + batch + '.csv';
      link.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (e) {
      setError(getErrorMessage(e));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div>
      <button disabled={busy} onClick={download}>
        <Download size={16} />
        {busy ? 'Preparing statement…' : 'Download statement'}
      </button>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
