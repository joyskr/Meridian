'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { createContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { CurrentOrganizationResponse } from '@meridian/contracts';
import { apiFetch } from '../lib/api';
import { OpsShell } from './OpsShell';

type SessionResponse = {
  user: {
    email: string;
  };
};

type NavItem = {
  href?: string;
  label: string;
  summary: string;
  disabled?: boolean;
};

const PRIMARY_NAV: NavItem[] = [
  {
    href: '/dashboard',
    label: 'Dashboard',
    summary: 'Overview and module shortcuts'
  },
  {
    href: '/onboarding',
    label: 'Onboarding',
    summary: 'Organization bootstrap and selection'
  },
  {
    href: '/team',
    label: 'Team',
    summary: 'Membership and RBAC administration'
  },
  {
    href: '/advertisers',
    label: 'Advertisers',
    summary: 'Advertiser master records'
  },
  {
    href: '/publishers',
    label: 'Publishers',
    summary: 'Publisher records and tier controls'
  },
  {
    href: '/offers',
    label: 'Offers',
    summary: 'Offer lifecycle and event payouts'
  },
  {
    href: '/offer-assignments',
    label: 'Assignments',
    summary: 'Publisher assignment and tracking control'
  },
  {
    label: 'Conversions',
    summary: 'Existing API module without a dedicated web route in this slice',
    disabled: true
  }
];

const SECONDARY_NAV: NavItem[] = [
  {
    href: '/payouts',
    label: 'Payouts',
    summary: 'Batches, rows, and adjustments'
  },
  {
    href: '/reports',
    label: 'Reports',
    summary: 'Read-only operational reporting'
  },
  {
    href: '/billing',
    label: 'Billing',
    summary: 'Subscription, entitlement, and usage state'
  },
  {
    href: '/audit',
    label: 'Audit',
    summary: 'Immutable organization audit trail'
  },
  {
    href: '/internal',
    label: 'Internal',
    summary: 'Platform-only support operations'
  }
];

const PUBLIC_ROUTES = [
  '/',
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/verify-email',
  '/resources',
  '/support'
];

export const WorkspaceContext = createContext<{
  organization: CurrentOrganizationResponse | null;
  status: 'loading' | 'ready' | 'error';
}>({ organization: null, status: 'loading' });

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [sessionEmail, setSessionEmail] = useState<string | null>(null);
  const [organization, setOrganization] = useState<CurrentOrganizationResponse | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const isPublicRoute = PUBLIC_ROUTES.includes(pathname ?? '/');
  const isInternalRoute = pathname?.startsWith('/internal') ?? false;

  useEffect(() => {
    if (isPublicRoute || isInternalRoute) {
      return;
    }

    setStatus('loading');
    let active = true;

    async function loadShellState() {
      try {
        const [sessionResponse, organizationResponse] = await Promise.all([
          apiFetch<SessionResponse>('/auth/session'),
          apiFetch<CurrentOrganizationResponse>('/organizations/current')
        ]);

        if (!active) {
          return;
        }

        setSessionEmail(sessionResponse.user.email);
        setOrganization(organizationResponse);
        setStatus('ready');
      } catch {
        if (!active) {
          return;
        }

        setSessionEmail(null);
        setOrganization(null);
        setStatus('error');
      }
    }

    void loadShellState();

    return () => {
      active = false;
    };
  }, [isPublicRoute, isInternalRoute, pathname]);

  if (isPublicRoute) {
    return <div className="public-app">{children}</div>;
  }

  if (isInternalRoute) {
    return <OpsShell>{children}</OpsShell>;
  }

  const currentNav = [...PRIMARY_NAV, ...SECONDARY_NAV].find((item) =>
    item.href ? matchesPath(pathname, item.href) : false
  );

  return (
    <div className="app-shell">
      <aside className="app-shell__sidebar">
        <div className="app-shell__brand">
          <div className="app-shell__brand-mark">M</div>
          <div>
            <p className="app-shell__brand-name">Meridian</p>
            <p className="app-shell__brand-meta">Agency operations console</p>
          </div>
        </div>

        <div className="app-shell__nav-group">
          <p className="app-shell__nav-label">Workspace</p>
          <nav className="app-nav">
            {PRIMARY_NAV.map((item) => (
              <SidebarLink key={item.href ?? item.label} item={item} pathname={pathname} />
            ))}
          </nav>
        </div>

        <div className="app-shell__nav-group">
          <p className="app-shell__nav-label">Finance and Ops</p>
          <nav className="app-nav">
            {SECONDARY_NAV.map((item) => (
              <SidebarLink key={item.href ?? item.label} item={item} pathname={pathname} />
            ))}
          </nav>
        </div>

        <div className="app-shell__sidebar-footer">
          <div className="app-shell__identity">
            <p className="app-shell__identity-label">Signed in</p>
            <p className="app-shell__identity-value">{sessionEmail ?? 'API session unavailable'}</p>
          </div>
          <div className="app-shell__identity">
            <p className="app-shell__identity-label">Organization</p>
            <p className="app-shell__identity-value">
              {organization?.organization?.name ?? 'No active organization'}
            </p>
            <p className="app-shell__identity-detail">
              {organization?.membership?.role ?? 'No active role'}
            </p>
          </div>
        </div>
      </aside>

      <div className="app-shell__content">
        <header className="app-shell__topbar">
          <div>
            <p className="app-shell__topbar-label">Current module</p>
            <h1 className="app-shell__topbar-title">{currentNav?.label ?? 'Meridian'}</h1>
          </div>
          <div className="app-shell__topbar-meta">
            <p>{currentNav?.summary ?? 'Frontend presentation layer only'}</p>
          </div>
        </header>

        <main className="app-shell__main">
          <WorkspaceContext.Provider value={{ organization, status }}>
            {children}
          </WorkspaceContext.Provider>
        </main>
      </div>
    </div>
  );
}

function SidebarLink({ item, pathname }: { item: NavItem; pathname: string | null }) {
  if (item.disabled || !item.href) {
    return (
      <div className="app-nav__link app-nav__link--disabled" aria-disabled="true">
        <span className="app-nav__title">{item.label}</span>
        <span className="app-nav__summary">{item.summary}</span>
      </div>
    );
  }

  const active = matchesPath(pathname, item.href);

  return (
    <Link
      className={active ? 'app-nav__link app-nav__link--active' : 'app-nav__link'}
      href={item.href}
    >
      <span className="app-nav__title">{item.label}</span>
      <span className="app-nav__summary">{item.summary}</span>
    </Link>
  );
}

function matchesPath(pathname: string | null, href: string) {
  if (!pathname) {
    return false;
  }

  if (href === '/') {
    return pathname === '/';
  }

  return pathname === href || pathname.startsWith(`${href}/`);
}
