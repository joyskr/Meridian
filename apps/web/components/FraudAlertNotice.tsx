'use client';
import { useEffect, useState } from 'react';
import Link from 'next/link';
import { apiFetch } from '../lib/api';
export function FraudAlertNotice({
  organizationId,
  role,
}: {
  organizationId?: string;
  role?: string;
}) {
  const [unread, setUnread] = useState(0);
  useEffect(() => {
    let live = true;
    setUnread(0);
    if (!organizationId || !['owner', 'admin'].includes(role ?? '')) return;
    const refresh = () => {
      void apiFetch<{ unread: number }>('/fraud/alerts')
        .then((next) => {
          if (live) setUnread(next.unread);
        })
        .catch(() => {});
    };
    refresh();
    window.addEventListener('fraud-alerts-updated', refresh);
    const timer = setInterval(refresh, 60000);
    return () => {
      live = false;
      clearInterval(timer);
      window.removeEventListener('fraud-alerts-updated', refresh);
    };
  }, [organizationId, role]);
  if (!unread) return null;
  return (
    <aside className="fraudNotice" aria-live="polite">
      <Link href="/fraud">
        {unread} active fraud {unread === 1 ? 'alert' : 'alerts'} · Review
        agency risk →
      </Link>
    </aside>
  );
}
