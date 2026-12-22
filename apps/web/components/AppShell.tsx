'use client';

import {
  LayoutDashboard,
  Building2,
  Users,
  Megaphone,
  Radio,
  Tags,
  Link2,
  Wallet,
  ChartNoAxesCombined,
  CreditCard,
  History,
  ShieldCheck,
  Menu,
  X,
  ChevronsUpDown,
  PanelsTopLeft,
} from 'lucide-react';
import './workspace.css';
import {FraudAlertNotice} from './FraudAlertNotice';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { createContext, useEffect, useState } from 'react';
import type { ReactNode } from 'react';
import type { CurrentOrganizationResponse } from '@meridian/contracts';
import { apiFetch } from '../lib/api';
import { OpsShell } from './OpsShell';

import type { CurrentSessionResponse } from '@meridian/contracts';

const icons: Record<string, typeof LayoutDashboard> = {
  Dashboard: LayoutDashboard,
  Organizations: Building2,
  Team: Users,
  Advertisers: Megaphone,
  Publishers: Radio,
  Offers: Tags,
  Assignments: Link2,
  Payouts: Wallet,
  'Fraud prevention': ShieldCheck,
  Reports: ChartNoAxesCombined,
  Billing: CreditCard,
  Audit: History,
  Internal: ShieldCheck,
};

type NavItem = {
  href?: string;
  label: string;
  summary: string;
  disabled?: boolean;
};

const PRIMARY_NAV: NavItem[] = [
  {
    href: '/onboarding',
    label: 'Organizations',
    summary: 'Organization bootstrap and selection',
  },
  {
    href: '/dashboard',
    label: 'Dashboard',
    summary: 'Overview and module shortcuts',
  },
  {
    href: '/team',
    label: 'Team',
    summary: 'Membership and RBAC administration',
  },
  {
    href: '/advertisers',
    label: 'Advertisers',
    summary: 'Advertiser master records',
  },
  {
    href: '/publishers',
    label: 'Publishers',
    summary: 'Publisher records and tier controls',
  },
  {
    href: '/offers',
    label: 'Offers',
    summary: 'Offer lifecycle and event payouts',
  },
  {
    href: '/offer-assignments',
    label: 'Assignments',
    summary: 'Publisher assignment and tracking control',
  },
  {
    href:'/conversions',
    label: 'Conversions',
    summary: 'Review and reconcile conversion decisions',
  },
];

const SECONDARY_NAV: NavItem[] = [
  {href:'/fraud',label:'Fraud prevention',summary:'Agency risk policies and suspicious traffic review'},
  {
    href: '/payouts',
    label: 'Payouts',
    summary: 'Batches, rows, and adjustments',
  },
  {
    href: '/reports',
    label: 'Reports',
    summary: 'Read-only operational reporting',
  },
  {
    href: '/billing',
    label: 'Billing',
    summary: 'Subscription, entitlement, and usage state',
  },
  {
    href: '/audit',
    label: 'Audit',
    summary: 'Immutable organization audit trail',
  },
  {
    href: '/internal',
    label: 'Internal',
    summary: 'Platform-only support operations',
  },
];

const PUBLIC_ROUTES = [
  '/',
  '/login',
  '/register',
  '/forgot-password',
  '/reset-password',
  '/verify-email',
  '/resources',
  '/support',
];

export const WorkspaceContext = createContext<{
  setOrganization?: (value: CurrentOrganizationResponse | null) => void;
  organization: CurrentOrganizationResponse | null;
  status: 'loading' | 'ready' | 'error';
}>({ organization: null, status: 'loading' });

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [menuOpen, setMenuOpen] = useState(false);
  useEffect(() => setMenuOpen(false), [pathname]);
  const [user, setUser] = useState<CurrentSessionResponse['user'] | null>(null);
  const sessionEmail = user?.email;
  const [organization, setOrganization] =
    useState<CurrentOrganizationResponse | null>(null);
  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>(
    'loading'
  );
  const isPublicRoute =
    pathname === '/publisher' ||
    pathname?.startsWith('/publisher/') ||
    PUBLIC_ROUTES.includes(pathname ?? '/');
  const isInternalRoute = pathname?.startsWith('/internal') ?? false;

  useEffect(() => {
    setUser(null);
    if (isPublicRoute || isInternalRoute) {
      return;
    }

    setStatus('loading');
    let active = true;

    async function loadShellState() {
      try {
        const [sessionResponse, organizationResponse] = await Promise.all([
          apiFetch<CurrentSessionResponse>('/auth/session'),
          apiFetch<CurrentOrganizationResponse>('/organizations/current'),
        ]);

        if (!active) {
          return;
        }

        setUser(sessionResponse.user);
        setOrganization(organizationResponse);
        setStatus('ready');
      } catch {
        if (!active) {
          return;
        }

        setUser(null);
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
    <div
      className={
        menuOpen ? 'app-shell workspace menu-open' : 'app-shell workspace'
      }
    >
      <aside id="workspace-menu" className="app-shell__sidebar">
        <div className="app-shell__brand">
          <svg width="34" height="34" viewBox="0 0 36 36" aria-hidden="true">
            <rect width="36" height="36" rx="10" fill="#4354ed" />
            <path
              d="M6 25 13 11 18 21 23 11 30 25"
              fill="none"
              stroke="white"
              strokeLinejoin="round"
              strokeWidth="3.5"
            />
          </svg>
          <div>
            <p className="app-shell__brand-name">Meridian</p>
          </div>
        </div>

        <div className="app-shell__nav-group">
          <p className="app-shell__nav-label">Workspace</p>
          <nav className="app-nav">
            {PRIMARY_NAV.filter((item) => !item.disabled).map((item) => (
              <SidebarLink
                key={item.href ?? item.label}
                item={item}
                pathname={pathname}
              />
            ))}
          </nav>
        </div>

        <div className="app-shell__nav-group">
          <p className="app-shell__nav-label">Finance and Ops</p>
          <nav className="app-nav">
            {SECONDARY_NAV.filter(
              (item) =>
                item.href !== '/internal' || user?.platform_admin === true
            ).map((item) => (
              <SidebarLink
                key={item.href ?? item.label}
                item={item}
                pathname={pathname}
              />
            ))}
          </nav>
        </div>

        <div className="app-shell__sidebar-footer">
          <div className="userBadge">
            {sessionEmail?.[0]?.toUpperCase() ?? '–'}
          </div>
          <div className="userDetails">
            <strong>{organization?.membership?.role ?? 'Member'}</strong>
            <span title={sessionEmail ?? ''}>
              {sessionEmail ?? 'Session unavailable'}
            </span>
          </div>
        </div>
      </aside>

      <div className="app-shell__content">
        <header className="app-shell__topbar">
          <button
            className="menuToggle"
            aria-label="Toggle navigation"
            aria-controls="workspace-menu"
            aria-expanded={menuOpen}
            onClick={() => setMenuOpen(!menuOpen)}
          >
            {menuOpen ? <X /> : <Menu />}
          </button>
          <PanelsTopLeft size={18} aria-hidden="true" />
          <h1 className="app-shell__topbar-title">
            {currentNav?.label ?? 'Meridian'}
          </h1>
          <Link
            className="orgPicker"
            href="/onboarding"
            title="Switch organization"
          >
            <Building2 size={16} />
            <span>
              {organization?.organization?.name ?? 'Select organization'}
            </span>
            <ChevronsUpDown size={15} />
          </Link>
        </header>

        <main className="app-shell__main">
          <WorkspaceContext.Provider
            value={{ organization, status, setOrganization }}
          >
            <FraudAlertNotice organizationId={organization?.organization?.id} role={organization?.membership?.role}/>
            {children}
          </WorkspaceContext.Provider>
        </main>
      </div>
    </div>
  );
}

function SidebarLink({
  item,
  pathname,
}: {
  item: NavItem;
  pathname: string | null;
}) {
  if (item.disabled || !item.href) {
    return (
      <div
        className="app-nav__link app-nav__link--disabled"
        aria-disabled="true"
      >
        <span className="app-nav__title">{item.label}</span>
        <span className="app-nav__summary">{item.summary}</span>
      </div>
    );
  }

  const Icon = icons[item.label] ?? LayoutDashboard;
  const active = matchesPath(pathname, item.href);

  return (
    <Link
      className={
        active ? 'app-nav__link app-nav__link--active' : 'app-nav__link'
      }
      aria-current={active ? 'page' : undefined}
      href={item.href}
    >
      <Icon size={18} strokeWidth={1.8} aria-hidden="true" />
      <span className="app-nav__title">{item.label}</span>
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
