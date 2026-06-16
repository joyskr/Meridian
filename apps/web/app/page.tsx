import Link from 'next/link';
import { PublicHeader } from '../components/PublicHeader';

const HERO_POINTS = [
  {
    title: 'Agency-first operations',
    detail: 'Built for teams that manage advertiser and publisher partnerships from one workspace.'
  },
  {
    title: 'Live operational control',
    detail: 'Track offers, conversions, payouts, and reporting with one source of truth.'
  },
  {
    title: 'Clear team workflows',
    detail: 'Keep owners, admins, managers, and analysts aligned across the same platform.'
  }
];

const TRUSTED_BRANDS = ['Acme', 'FinVista', 'NextWave', 'BrightPath', 'Webify', 'PeakStart'];

const CAPABILITIES = [
  {
    title: 'Offer management',
    description: 'Create offers and keep campaign operations organized.'
  },
  {
    title: 'Publisher management',
    description: 'Manage partner records, tiers, and relationship details.'
  },
  {
    title: 'Advertiser management',
    description: 'Handle advertiser records and the offers attached to them.'
  },
  {
    title: 'Conversion tracking',
    description: 'Capture performance events with reliable attribution.'
  },
  {
    title: 'Payout automation',
    description: 'Approve batches and keep payment workflows moving.'
  },
  {
    title: 'Reporting and analytics',
    description: 'Review operational performance without leaving the platform.'
  },
  {
    title: 'Team collaboration',
    description: 'Coordinate work across operators, finance, and support.'
  }
];

const PRICING_PLANS = [
  {
    badge: 'Limited Early Access',
    name: 'Founding Customer Plan',
    price: '$29/month',
    description: 'Locked-in pricing for the first 20 customers.',
    featured: true,
    cta: 'Get Started'
  },
  {
    badge: 'Standard',
    name: 'Starter Plan',
    price: '$49/month',
    description: 'Built for growing performance agencies.',
    featured: false,
    cta: 'Start Free Trial'
  }
];

const PRICING_FEATURES = [
  '30-day free trial',
  'Unlimited advertisers',
  'Unlimited publishers',
  'Unlimited offers',
  'Conversion tracking',
  'Payout management',
  'Reporting and analytics',
  'Team collaboration',
  'Audit history',
  'Email support'
];

export default function HomePage() {
  return (
    <main className="landing">
      <section className="landing-hero" id="product">
        <PublicHeader />

        <div className="landing-hero__grid">
          <div className="landing-hero__copy">
            <p className="landing-kicker">Performance marketing for agency operators</p>
            <h1>
              Built for performance marketing agencies
              <br />
              managing advertiser and publisher partnerships
              <span>in one platform</span>
            </h1>
            <p className="landing-hero__summary">
              Meridian helps agency teams manage offers, track performance, reconcile payouts, and
              keep collaboration simple across the same operating workspace.
            </p>

            <div className="landing-hero__cta">
              <Link className="button button--primary button--large" href="/register">
                Create Account
              </Link>
              <Link className="button button--ghost-light button--large" href="/login">
                Log In
              </Link>
            </div>

            <div className="landing-hero__points">
              {HERO_POINTS.map((point) => (
                <article className="landing-point" key={point.title}>
                  <span className="landing-point__icon" />
                  <div>
                    <h2>{point.title}</h2>
                    <p>{point.detail}</p>
                  </div>
                </article>
              ))}
            </div>
          </div>

          <div className="landing-preview" aria-label="Product preview">
            <div className="landing-preview__chrome">
              <div className="landing-preview__topbar">
                <div className="landing-preview__brand">
                  <span className="landing-preview__brand-mark">M</span>
                  <span>MERIDIAN</span>
                </div>
                <div className="landing-preview__user">
                  <span className="landing-preview__avatar">AD</span>
                  <span>Acme Agency</span>
                </div>
              </div>

              <div className="landing-preview__body">
                <aside className="landing-preview__sidebar">
                  {[
                    'Dashboard',
                    'Advertisers',
                    'Publishers',
                    'Offers',
                    'Assignments',
                    'Payouts',
                    'Reports',
                    'Billing',
                    'Audit'
                  ].map((item, index) => (
                    <div
                      key={item}
                      className={
                        index === 0 ? 'landing-preview__nav landing-preview__nav--active' : 'landing-preview__nav'
                      }
                    >
                      <span className="landing-preview__nav-dot" />
                      <span>{item}</span>
                    </div>
                  ))}
                </aside>

                <section className="landing-preview__main">
                  <div className="landing-preview__cards">
                    {[
                      ['Clicks', '124,543', '+12.5%'],
                      ['Conversions', '8,752', '+18.7%'],
                      ['Payouts', '$45,231.89', '+9.3%'],
                      ['Revenue', '$62,198.45', '+14.1%']
                    ].map(([label, value, delta]) => (
                      <article className="landing-mini-card" key={label}>
                        <p>{label}</p>
                        <strong>{value}</strong>
                        <span>{delta}</span>
                      </article>
                    ))}
                  </div>

                  <div className="landing-preview__grid">
                    <div className="landing-chart">
                      <div className="landing-chart__header">
                        <h3>Performance overview</h3>
                        <p>Conversions vs payouts</p>
                      </div>
                      <div className="landing-chart__plot">
                        <span className="landing-chart__line landing-chart__line--blue" />
                        <span className="landing-chart__line landing-chart__line--gray" />
                      </div>
                    </div>

                    <div className="landing-panel">
                      <h3>Top offers</h3>
                      <ul>
                        <li>
                          <span>Finance Pro</span>
                          <strong>3,245</strong>
                        </li>
                        <li>
                          <span>Loan Express</span>
                          <strong>2,187</strong>
                        </li>
                        <li>
                          <span>Credit Card Plus</span>
                          <strong>1,834</strong>
                        </li>
                        <li>
                          <span>Invest Smart</span>
                          <strong>1,486</strong>
                        </li>
                        <li>
                          <span>Budget Helper</span>
                          <strong>1,276</strong>
                        </li>
                      </ul>
                    </div>
                  </div>

                  <div className="landing-preview__bottom">
                    <div className="landing-panel landing-panel--compact">
                      <h3>Recent activity</h3>
                      <ul>
                        <li>
                          <span>Payout batch PB-2024-0056 completed</span>
                          <strong>2m ago</strong>
                        </li>
                        <li>
                          <span>New advertiser Acme Corp. created</span>
                          <strong>15m ago</strong>
                        </li>
                        <li>
                          <span>Offer Finance Pro paused</span>
                          <strong>1h ago</strong>
                        </li>
                      </ul>
                    </div>

                    <div className="landing-panel landing-panel--compact">
                      <h3>Quick actions</h3>
                      <div className="landing-action-list">
                        <button type="button">Create Offer</button>
                        <button type="button">Create Assignment</button>
                        <button type="button">Run Payout</button>
                      </div>
                    </div>
                  </div>
                </section>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="landing-trust">
        <p>Trusted by teams at growing agencies</p>
        <div className="landing-trust__grid">
          {TRUSTED_BRANDS.map((brand) => (
            <span key={brand}>{brand}</span>
          ))}
        </div>
      </section>

      <section className="landing-features" id="features">
        <div className="landing-section-heading">
          <h2>
            One platform for the work agencies actually do
            <br />
            from <span>offer to payout</span>
          </h2>
        </div>

        <div className="landing-feature-grid">
          {CAPABILITIES.map((feature) => (
            <article className="landing-feature-card" key={feature.title}>
              <span className="landing-feature-card__icon" />
              <div>
                <h3>{feature.title}</h3>
                <p>{feature.description}</p>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="landing-pricing" id="pricing">
        <div className="landing-section-heading">
          <p className="landing-kicker landing-kicker--light">Pricing</p>
          <h2>Simple pricing for growing performance agencies</h2>
          <p>
            Meridian keeps pricing straightforward with two clear plans and a 30-day free trial.
          </p>
        </div>

        <div className="landing-pricing__grid">
          {PRICING_PLANS.map((plan) => (
            <article
              className={plan.featured ? 'landing-pricing__card landing-pricing__card--featured' : 'landing-pricing__card'}
              key={plan.name}
            >
              <div className="landing-pricing__plan">
                <div>
                  <p className="landing-pricing__badge">{plan.badge}</p>
                  <h3>{plan.name}</h3>
                </div>
                <p className="landing-pricing__price">
                  <strong>{plan.price}</strong>
                  <span>{plan.description}</span>
                </p>
              </div>

              <ul className="landing-pricing__list">
                {PRICING_FEATURES.map((feature) => (
                  <li key={`${plan.name}-${feature}`}>{feature}</li>
                ))}
              </ul>

              <div className="landing-pricing__actions">
                <Link
                  className={plan.featured ? 'button button--primary button--large' : 'button button--ghost button--large'}
                  href="/register"
                >
                  {plan.cta}
                </Link>
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className="landing-cta" id="pricing">
        <div className="landing-cta__icon">
          <span />
        </div>
        <div className="landing-cta__copy">
          <h2>Ready to run agency operations in one place?</h2>
          <p>Join teams that use Meridian to manage advertiser and publisher partnerships every day.</p>
        </div>
        <div className="landing-cta__actions">
          <Link className="button button--primary button--large" href="/register">
            Create Your Account
          </Link>
          <Link className="button button--ghost button--large" href="/login">
            Log In
          </Link>
        </div>
      </section>

      <section className="landing-support" id="support">
        <div className="landing-support__heading">
          <p className="landing-kicker landing-kicker--light">Support</p>
          <h2>Need help? Meridian support is ready.</h2>
          <p>
            Contact the team, review common setup questions, or use the help center when you need a
            quick answer.
          </p>
        </div>

        <div className="landing-support__grid">
          <article className="landing-support-card">
            <h3>Contact</h3>
            <p>Reach the Meridian team for account and product questions.</p>
          </article>
          <article className="landing-support-card">
            <h3>FAQ</h3>
            <p>Get quick answers to common onboarding and workspace questions.</p>
          </article>
          <article className="landing-support-card">
            <h3>Help Center</h3>
            <p>Review practical guidance for getting started with Meridian.</p>
          </article>
          <article className="landing-support-card">
            <h3>Email Support</h3>
            <p>Use email when you need a direct response from the support team.</p>
          </article>
        </div>
      </section>

      <footer className="landing-footer" id="about">
        <div className="landing-footer__brand">
          <div className="landing-footer__logo">
            <span className="landing-brand__mark">M</span>
            <span className="landing-brand__wordmark">MERIDIAN</span>
          </div>
          <p>
            Meridian is the agency-first platform for managing advertiser and publisher partnerships
            in one place.
          </p>
        </div>

        <div className="landing-footer__content">
          <div className="landing-footer__columns">
            <div>
              <h3>Product</h3>
              <a href="#features">Features</a>
              <a href="#pricing">Pricing</a>
              <a href="#support">Support</a>
            </div>
            <div>
              <h3>Resources</h3>
              <a href="/support">Documentation</a>
              <a href="/support">API Reference</a>
              <a href="/support">Changelog</a>
            </div>
            <div>
              <h3>Support</h3>
              <a href="/support">Contact</a>
              <a href="/support">FAQ</a>
              <a href="/support">Email Support</a>
            </div>
          </div>

          <div className="landing-footer__card">
            <h3>New to Meridian?</h3>
            <p>Create an account and start managing your agency operations today.</p>
            <Link className="button button--ghost-light" href="/register">
              Create Account
            </Link>
          </div>
        </div>
      </footer>

      <div className="landing-copyright">© 2026 Meridian Software. All rights reserved.</div>
    </main>
  );
}
