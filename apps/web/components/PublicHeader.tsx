'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';

type MenuItem = {
  label: string;
  href?: string;
};

type MenuGroup = {
  title: string;
  items: MenuItem[];
};

type MenuConfig = {
  label: string;
  href?: string;
  groups?: MenuGroup[];
};

const MENUS: MenuConfig[] = [
  {
    label: 'Features',
    href: '#features'
  },
  {
    label: 'Pricing',
    href: '#pricing'
  },
  {
    label: 'Resources',
    href: '/resources'
  },
  {
    label: 'Support',
    href: '/support'
  }
];

export function PublicHeader() {
  const [activeMenu, setActiveMenu] = useState<string | null>(null);

  useEffect(() => {
    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') {
        setActiveMenu(null);
      }
    }

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const openMenu = useMemo(() => MENUS.find((menu) => menu.label === activeMenu) ?? null, [activeMenu]);

  return (
    <header className="landing-nav" onMouseLeave={() => setActiveMenu(null)}>
      <Link className="landing-brand" href="/">
        <span className="landing-brand__mark">M</span>
        <span className="landing-brand__wordmark">MERIDIAN</span>
      </Link>

      <nav className="landing-nav__links" aria-label="Primary">
        {MENUS.map((menu) => (
          <div
            className={menu.groups ? 'landing-nav__menu' : 'landing-nav__menu landing-nav__menu--single'}
            key={menu.label}
            onMouseEnter={() => setActiveMenu(menu.label)}
            onFocusCapture={() => setActiveMenu(menu.label)}
          >
            {menu.groups ? (
              <button
                className="landing-nav__link landing-nav__trigger"
                type="button"
                aria-expanded={activeMenu === menu.label}
                aria-haspopup="menu"
                onClick={() => setActiveMenu((current) => (current === menu.label ? null : menu.label))}
              >
                {menu.label}
              </button>
            ) : (
              <Link className="landing-nav__link" href={menu.href ?? '#'}>
                {menu.label}
              </Link>
            )}

            {menu.groups ? (
              <div
                className={
                  menu.label === 'Resources'
                    ? activeMenu === menu.label
                      ? 'landing-dropdown landing-dropdown--compact landing-dropdown--open'
                      : 'landing-dropdown landing-dropdown--compact'
                    : activeMenu === menu.label
                      ? 'landing-mega-menu landing-mega-menu--open'
                      : 'landing-mega-menu'
                }
              >
                {menu.groups.map((group) => (
                  <section
                    className={
                      menu.label === 'Resources'
                        ? 'landing-dropdown__group'
                        : 'landing-mega-menu__group'
                    }
                    key={group.title}
                  >
                    <h2>{group.title}</h2>
                    <div className="landing-mega-menu__items">
                      {group.items.map((item) => (
                        <Link
                          className={
                            menu.label === 'Resources'
                              ? 'landing-dropdown__item'
                              : 'landing-mega-menu__item'
                          }
                          href={item.href ?? '#support'}
                          key={item.label}
                        >
                          <span className="landing-mega-menu__icon">•</span>
                          <strong>{item.label}</strong>
                        </Link>
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            ) : null}
          </div>
        ))}
      </nav>

      <div className="landing-nav__actions">
        <Link className="button button--ghost-light" href="/login">
          Log In
        </Link>
        <Link className="button button--primary" href="/register">
          Create Account
        </Link>
      </div>

      {openMenu ? <div className="landing-nav__backdrop" onMouseEnter={() => setActiveMenu(null)} /> : null}
    </header>
  );
}
