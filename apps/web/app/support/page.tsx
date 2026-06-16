import Link from 'next/link';
import { PublicHeader } from '../../components/PublicHeader';

const SUPPORT_ITEMS = [
  {
    title: 'Contact',
    body: 'Reach the Meridian team for account, onboarding, or product questions.'
  },
  {
    title: 'FAQ',
    body: 'Review answers to common questions about getting started with Meridian.'
  },
  {
    title: 'Help Center',
    body: 'Use practical setup guidance and workspace documentation when you need it.'
  },
  {
    title: 'Email Support',
    body: 'Send a direct message when you need help from the support team.'
  }
];

export default function SupportPage() {
  return (
    <main className="landing">
      <section className="landing-hero landing-hero--support">
        <PublicHeader />

        <div className="landing-support-page">
          <div className="landing-support-page__copy">
            <p className="landing-kicker">Support</p>
            <h1>
              Help for teams getting started with
              <span>Meridian</span>
            </h1>
            <p className="landing-hero__summary">
              Support is intentionally lightweight. Use the resources below to get help, review
              common questions, or contact the Meridian team.
            </p>
            <div className="landing-hero__cta">
              <Link className="button button--primary button--large" href="/register">
                Create Account
              </Link>
              <Link className="button button--ghost-light button--large" href="/">
                Back to Home
              </Link>
            </div>
          </div>

          <div className="landing-support-page__grid">
            {SUPPORT_ITEMS.map((item) => (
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
