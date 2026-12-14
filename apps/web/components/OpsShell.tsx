'use client';

import {
  LayoutDashboard,
  Building2,
  Users,
  CreditCard,
  LifeBuoy,
  Search,
  History,
  ListChecks,
  Mail,
  Flag,
  Settings,
  Activity,
  ArrowLeft,
  Menu,
  X,
  ShieldCheck,
  type LucideIcon,
} from 'lucide-react';
import './finance.css';
import Link from 'next/link';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { redirect, usePathname } from 'next/navigation';
import { apiFetch } from '../lib/api';

import type { CurrentSessionResponse } from '@meridian/contracts';

type OpsNavItem = {
  href: string;
  label: string;
  icon: LucideIcon;
};

const OPS_NAV: Array<{ title: string; items: OpsNavItem[] }> = [
  {
    title: 'Overview',
    items: [{ href: '/internal', label: 'Overview', icon: LayoutDashboard }],
  },
  {
    title: 'Core',
    items: [
      {
        href: '/internal/organizations',
        label: 'Organizations',
        icon: Building2,
      },
      { href: '/internal/users', label: 'Users', icon: Users },
      {
        href: '/internal/subscriptions',
        label: 'Subscriptions',
        icon: CreditCard,
      },
    ],
  },
  {
    title: 'Operations',
    items: [
      { href: '/internal/support', label: 'Support', icon: LifeBuoy },
      {
        href: '/internal/investigations',
        label: 'Investigations',
        icon: Search,
      },
      { href: '/internal/audit', label: 'Audit', icon: History },
    ],
  },
  {
    title: 'Infrastructure',
    items: [
      { href: '/internal/jobs', label: 'Jobs', icon: ListChecks },
      {
        href: '/internal/email-deliveries',
        label: 'Email Deliveries',
        icon: Mail,
      },
      { href: '/internal/feature-flags', label: 'Feature Flags', icon: Flag },
      {
        href: '/internal/configuration',
        label: 'Configuration',
        icon: Settings,
      },
      {
        href: '/internal/system-health',
        label: 'System Health',
        icon: Activity,
      },
    ],
  },
];

export function OpsShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const [user, setUser] = useState<CurrentSessionResponse['user'] | null>();

  useEffect(() => {
    let active = true;

    async function loadSession() {
      try {
        const response =
          await apiFetch<CurrentSessionResponse>('/auth/session');

        if (active) {
          setUser(response.user);
        }
      } catch {
        if (active) {
          setUser(null);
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
      OPS_NAV.flatMap((group) => group.items).find((item) =>
        matchesPath(pathname, item.href)
      ) ?? null,
    [pathname]
  );

  const [open, setOpen] = useState(false);
  if (user === undefined) return <p role="status">Checking access…</p>;
  if (!user) redirect('/login');
  if (user.platform_admin !== true) redirect('/dashboard');
  const sessionEmail = user.email;
  return (
    <div
      className={open ? 'app-shell workspace menu-open' : 'app-shell workspace'}
    >
      <aside id="operator-nav" className="app-shell__sidebar">
        <Link href="/dashboard" className="app-shell__brand">
          <ArrowLeft size={17} />
          <span className="app-shell__brand-name">Meridian</span>
        </Link>
        {OPS_NAV.map((group) => (
          <div className="app-shell__nav-group" key={group.title}>
            <p className="app-shell__nav-label">{group.title}</p>
            <nav className="app-nav" aria-label={group.title}>
              {group.items.map(({ icon: Icon, href, label }) => (
                <Link
                  key={href}
                  href={href}
                  onClick={() => setOpen(false)}
                  aria-current={currentNav?.href === href ? 'page' : undefined}
                  className={
                    currentNav?.href === href
                      ? 'app-nav__link app-nav__link--active'
                      : 'app-nav__link'
                  }
                >
                  <Icon size={17} />
                  <span className="app-nav__title">{label}</span>
                </Link>
              ))}
            </nav>
          </div>
        ))}
      </aside>
      <div className="app-shell__content">
        <header className="app-shell__topbar">
          <button
            className="menuToggle"
            aria-label="Toggle navigation"
            aria-controls="operator-nav"
            aria-expanded={open}
            onClick={() => setOpen(!open)}
          >
            {open ? <X /> : <Menu />}
          </button>
          <ShieldCheck size={19} />
          <strong className="app-shell__topbar-title">Internal Ops</strong>
          <Link className="orgPicker" href="/dashboard">
            <ArrowLeft size={15} />
            <span>Workspace</span>
          </Link>
        </header>
        <main className="app-shell__main">{children}</main>
        {sessionEmail && (
          <p className="opsAccount">Signed in as {sessionEmail}</p>
        )}
      </div>
    </div>
  );
}
function matchesPath(pathname: string | null, href: string) {
  if (!pathname) {
    return false;
  }

  return pathname === href;
}
