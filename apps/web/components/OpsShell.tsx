'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { apiFetch } from '../lib/api';

type SessionResponse = {
  user: {
    email: string;
  };
};

type OpsNavItem = {
  href: string;
  label: string;
  summary: string;
};

const OPS_NAV: Array<{ title: string; items: OpsNavItem[] }> = [
  {
    title: 'Overview',
    items: [{ href: '/internal', label: 'Overview', summary: 'Platform health and operator shortcuts' }]
  },
  {
    title: 'Core',
    items: [
      { href: '/internal/organizations', label: 'Organizations', summary: 'Cross-tenant lookup and inspection' },
      { href: '/internal/users', label: 'Users', summary: 'User lookup and identity review' },
      { href: '/internal/subscriptions', label: 'Subscriptions', summary: 'Billing state and entitlement review' }
    ]
  },
  {
    title: 'Operations',
    items: [
      { href: '/internal/support', label: 'Support', summary: 'Operator-assisted case handling' },
      { href: '/internal/investigations', label: 'Investigations', summary: 'Cross-tenant investigation workflows' },
      { href: '/internal/audit', label: 'Audit', summary: 'Privileged-access audit review' }
    ]
  },
  {
    title: 'Infrastructure',
    items: [
      { href: '/internal/jobs', label: 'Jobs', summary: 'Background operations and queue visibility' },
      { href: '/internal/email-deliveries', label: 'Email Deliveries', summary: 'Verification and reset delivery tracing' },
      { href: '/internal/feature-flags', label: 'Feature Flags', summary: 'Platform toggles and rollout controls' },
      { href: '/internal/configuration', label: 'Configuration', summary: 'System settings and operational config' },
      { href: '/internal/system-health', label: 'System Health', summary: 'Platform health and service status' }
    ]
  },
  {
    title: 'Security',
    items: [{ href: '/internal/audit', label: 'Internal Audit', summary: 'Privileged-access audit trail' }]
  }
];

export function OpsShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [sessionEmail, setSessionEmail] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    async function loadSession() {
      try {
        const response = await apiFetch<SessionResponse>('/auth/session');

        if (active) {
          setSessionEmail(response.user.email);
        }
      } catch {
        if (active) {
          setSessionEmail(null);
        }
      }
    }

    void loadSession();

    return () => {
      active = false;
    };
  }, []);

  const currentNav = useMemo(
    () =>
      OPS_NAV.flatMap((group) => group.items).find((item) => matchesPath(pathname, item.href)) ?? null,
    [pathname]
  );

  return (
    <div className="ops-shell">
      <aside className="ops-shell__sidebar">
        <div className="ops-shell__brand">
          <div className="ops-shell__brand-mark">M</div>
          <div>
            <p className="ops-shell__brand-name">Meridian Ops</p>
            <p className="ops-shell__brand-meta">Platform administration</p>
          </div>
        </div>

        <div className="ops-shell__nav-group">
          <p className="ops-shell__nav-label">Overview</p>
          <nav className="ops-nav">
            {OPS_NAV[0].items.map((item) => (
              <OpsLink key={item.href} item={item} pathname={pathname} />
            ))}
          </nav>
        </div>

        <div className="ops-shell__nav-group">
          <p className="ops-shell__nav-label">Core</p>
          <nav className="ops-nav">
            {OPS_NAV[1].items.map((item) => (
              <OpsLink key={item.href} item={item} pathname={pathname} />
            ))}
          </nav>
        </div>

        <div className="ops-shell__nav-group">
          <p className="ops-shell__nav-label">Operations</p>
          <nav className="ops-nav">
            {OPS_NAV[2].items.map((item) => (
              <OpsLink key={item.href} item={item} pathname={pathname} />
            ))}
          </nav>
        </div>

        <div className="ops-shell__nav-group">
          <p className="ops-shell__nav-label">Infrastructure</p>
          <nav className="ops-nav">
            {OPS_NAV[3].items.map((item) => (
              <OpsLink key={item.href} item={item} pathname={pathname} />
            ))}
          </nav>
        </div>

        <div className="ops-shell__nav-group">
          <p className="ops-shell__nav-label">Security</p>
          <nav className="ops-nav">
            {OPS_NAV[4].items.map((item) => (
              <OpsLink key={item.href} item={item} pathname={pathname} />
            ))}
          </nav>
        </div>

        <div className="ops-shell__sidebar-footer">
          <div className="ops-shell__identity">
            <p className="ops-shell__identity-label">Signed in</p>
            <p className="ops-shell__identity-value">{sessionEmail ?? 'API session unavailable'}</p>
          </div>
          <div className="ops-shell__identity">
            <p className="ops-shell__identity-label">Context</p>
            <p className="ops-shell__identity-value">No tenant context required</p>
            <p className="ops-shell__identity-detail">PlatformActor only</p>
          </div>
        </div>
      </aside>

      <div className="ops-shell__content">
        <header className="ops-shell__topbar">
          <div>
            <p className="ops-shell__topbar-label">Current module</p>
            <h1 className="ops-shell__topbar-title">{currentNav?.label ?? 'Overview'}</h1>
          </div>
          <div className="ops-shell__topbar-meta">
            <p>{currentNav?.summary ?? 'Cross-tenant platform operations'}</p>
          </div>
        </header>

        <main className="ops-shell__main">{children}</main>
      </div>
    </div>
  );
}

function OpsLink({ item, pathname }: { item: OpsNavItem; pathname: string | null }) {
  const active = matchesPath(pathname, item.href);

  return (
    <Link className={active ? 'ops-nav__link ops-nav__link--active' : 'ops-nav__link'} href={item.href}>
      <span className="ops-nav__title">{item.label}</span>
      <span className="ops-nav__summary">{item.summary}</span>
    </Link>
  );
}

function matchesPath(pathname: string | null, href: string) {
  if (!pathname) {
    return false;
  }

  return pathname === href || pathname.startsWith(`${href}/`);
}
