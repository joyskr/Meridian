'use client';
import { useEffect, useState, type ReactNode } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import {
  LayoutDashboard,
  Tags,
  ClipboardCheck,
  LogOut,
  RefreshCw,
  Webhook,
  ChartNoAxesCombined,
  Wallet,
  CreditCard,
} from 'lucide-react';
import { ApiError, apiFetch, getErrorMessage } from '../../lib/api';

export type Identity = {
  publisher_id: string;
  publisher: string;
  agency: string;
  email: string;
  conversions: boolean;
  earnings: boolean;
  payments: boolean;
  manage_postbacks: boolean;
  retry_postbacks: boolean;
  reports: boolean;
  export_reports: boolean;
};
export function usePublisherData<T>(path: string) {
  const router = useRouter();
  const [data, setData] = useState<T>(),
    [error, setError] = useState(''),
    [revision, setRevision] = useState(0);
  useEffect(() => {
    let active = true;
    setData(undefined);
    setError('');
    apiFetch<T>(path, { cache: 'no-store' })
      .then((result) => {
        if (active) setData(result);
      })
      .catch((e) => {
        if (active) {
          if (e instanceof ApiError && e.status === 401)
            router.replace('/publisher/login');
          else setError(getErrorMessage(e));
        }
      });
    return () => {
      active = false;
    };
  }, [path, revision, router]);
  return { data, error, reload: () => setRevision((n) => n + 1) };
}
export function Workspace({
  children,
}: {
  children: (user: Identity) => ReactNode;
}) {
  const {
    data: user,
    error,
    reload,
  } = usePublisherData<Identity>('/publisher/session');
  const path = usePathname();
  const [logoutError, setLogoutError] = useState('');
  async function logout() {
    try {
      await apiFetch('/publisher/logout', { method: 'POST' });
      window.location.replace('/publisher/login');
    } catch (e) {
      setLogoutError(getErrorMessage(e));
    }
  }
  return (
    <section className="pubHome">
      {error && (
        <p role="alert">
          {error} <button onClick={reload}>Retry</button>
        </p>
      )}
      {!user && !error && <p>Opening your workspace…</p>}
      {user && (
        <>
          <div className="pubTop">
            <div>
              <small>{user.agency}</small>
              <h1>{user.publisher}</h1>
              <p>{user.email}</p>
            </div>
            <button onClick={logout}>
              <LogOut size={16} />
              Sign out
            </button>
          </div>
          {logoutError && <p role="alert">{logoutError}</p>}
          <nav className="pubNav" aria-label="Publisher workspace">
            {[
              [LayoutDashboard, 'Dashboard', '/publisher'],
              [Tags, 'My offers', '/publisher/offers'],
              [ClipboardCheck, 'Conversions', '/publisher/conversions'],
              [ChartNoAxesCombined, 'Reports', '/publisher/reports'],
              [Webhook, 'Postbacks', '/publisher/postbacks'],
              [Wallet, 'Earnings', '/publisher/earnings'],
              [CreditCard, 'Payments', '/publisher/payments'],
            ].map(([Icon, label, href]) => {
              const I = Icon as typeof Tags,
                link = String(href),
                selected =
                  link === '/publisher' ? path === link : path.startsWith(link);
              return (
                <Link
                  key={link}
                  href={link}
                  aria-current={selected ? 'page' : undefined}
                >
                  <I size={17} />
                  {String(label)}
                </Link>
              );
            })}
          </nav>
          {children(user)}
        </>
      )}
    </section>
  );
}
export function LoadState({
  error,
  reload,
}: {
  error: string;
  reload: () => void;
}) {
  return error ? (
    <p role="alert">
      {error} <button onClick={reload}>Retry</button>
    </p>
  ) : (
    <p className="pubLoading">Loading…</p>
  );
}
export function Refresh({ reload }: { reload: () => void }) {
  return (
    <button onClick={reload}>
      <RefreshCw size={15} />
      Refresh
    </button>
  );
}
