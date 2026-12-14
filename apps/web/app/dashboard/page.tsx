'use client';

import Link from 'next/link';
import { useContext } from 'react';
import { WorkspaceContext } from '../../components/AppShell';

export default function DashboardPage() {
  const { organization, status } = useContext(WorkspaceContext);
  if (status === 'loading') return <p role="status">Loading workspace…</p>;
  if (status === 'error') {
    return (
      <p role="alert">
        Couldn’t load your workspace. <Link href="/login">Sign in again</Link>
      </p>
    );
  }
  if (!organization?.organization) {
    return (
      <Link href="/onboarding">
        Select an organization to open your dashboard
      </Link>
    );
  }

  return (
    <section className="page-shell">
      <article className="panel">
        <h2>{organization.organization.name}</h2>
        <p className="panel__muted">
          Your role is {organization.membership?.role}
        </p>
        <Link href="/onboarding">Switch organization</Link>
      </article>
      <div className="panel-grid">
        <Link className="panel" href="/offers">
          <h2>Offers</h2>
          <p>Review campaigns and their events.</p>
        </Link>
        <Link className="panel" href="/publishers">
          <h2>Publishers</h2>
          <p>Manage your publisher network.</p>
        </Link>
        <Link className="panel" href="/reports">
          <h2>Reports</h2>
          <p>Check clicks, conversions and payouts.</p>
        </Link>
      </div>
    </section>
  );
}
