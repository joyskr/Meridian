import Link from 'next/link';
import { PublicHeader } from '../../components/PublicHeader';

const RESOURCE_ITEMS = [
  {
    title: 'Documentation',
    body: 'Learn the current Meridian workflow and how the platform fits agency operations.'
  },
  {
    title: 'API Reference',
    body: 'Review the public API surfaces used by the Meridian web application.'
  },
  {
    title: 'Changelog',
    body: 'See recent product updates and shipped improvements.'
  }
];

export default function ResourcesPage() {
  return (
    <main className="landing">
      <section className="landing-hero landing-hero--support">
        <PublicHeader />

        <div className="landing-support-page">
          <div className="landing-support-page__copy">
            <p className="landing-kicker">Resources</p>
            <h1>
              Helpful product
              <span>resources</span>
            </h1>
            <p className="landing-hero__summary">
              Find product documentation, API references, and changelog updates in one simple place.
            </p>
            <div className="landing-hero__cta">
              <Link className="button button--primary button--large" href="/register">
                Create Account
              </Link>
              <Link className="button button--ghost-light button--large" href="/support">
                Contact Support
              </Link>
            </div>
          </div>

          <div className="landing-support-page__grid">
            {RESOURCE_ITEMS.map((item) => (
              <article className="landing-support-card" key={item.title}>
                <h2>{item.title}</h2>
                <p>{item.body}</p>
              </article>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
