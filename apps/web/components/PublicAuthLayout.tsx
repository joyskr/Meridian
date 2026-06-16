import Link from 'next/link';
import type { ReactNode } from 'react';

type Highlight = {
  title: string;
  detail: string;
};

type PublicAuthLayoutProps = {
  eyebrow?: string;
  title: ReactNode;
  description: ReactNode;
  highlights: Highlight[];
  cardTitle: string;
  cardDescription: ReactNode;
  children: ReactNode;
};

export function PublicAuthLayout({
  eyebrow,
  title,
  description,
  highlights,
  cardTitle,
  cardDescription,
  children
}: PublicAuthLayoutProps) {
  return (
    <main className="public-auth">
      <section className="public-auth__shell">
        <div className="public-auth__topbar">
          <Link className="public-auth__brand" href="/">
            <span className="landing-brand__mark">M</span>
            <span className="landing-brand__wordmark">MERIDIAN</span>
          </Link>

          <div className="public-auth__topbar-actions">
            <Link href="/support">Support</Link>
            <Link href="/resources">Resources</Link>
          </div>
        </div>

        <div className="public-auth__grid">
          <div className="public-auth__copy">
            {eyebrow ? <p className="landing-kicker">{eyebrow}</p> : null}
            <h1 className="public-auth__title">{title}</h1>
            <div className="public-auth__description">{description}</div>

            <div className="public-auth__highlights">
              {highlights.map((highlight) => (
                <article className="public-auth__feature" key={highlight.title}>
                  <span className="public-auth__feature-icon" />
                  <div>
                    <h2>{highlight.title}</h2>
                    <p>{highlight.detail}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>

          <section className="public-auth__card">
            <div className="public-auth__card-header">
              {eyebrow ? <p className="landing-kicker landing-kicker--light">Meridian access</p> : null}
              <h2>{cardTitle}</h2>
              <p className="public-auth__card-description">{cardDescription}</p>
            </div>
            {children}
          </section>
        </div>
      </section>
    </main>
  );
}
