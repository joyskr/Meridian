'use client';

import { useEffect, useState } from 'react';
import type {
  BillingEntitlementsResponse,
  BillingPlansResponse,
  BillingSubscriptionResponse,
  BillingUsageResponse,
  CurrentOrganizationResponse
} from '@meridian/contracts';
import { EmptyState } from '../../components/EmptyState';
import { ErrorState } from '../../components/ErrorState';
import { LoadingState } from '../../components/LoadingState';
import { PageHeader } from '../../components/PageHeader';
import { SectionCard } from '../../components/SectionCard';
import { StatusBadge } from '../../components/StatusBadge';
import { apiFetch, getErrorMessage } from '../../lib/api';

type SessionResponse = {
  user: {
    email: string;
  };
};

export function BillingClient() {
  const [sessionEmail, setSessionEmail] = useState<string | null>(null);
  const [currentOrganization, setCurrentOrganization] = useState<CurrentOrganizationResponse | null>(null);
  const [subscription, setSubscription] = useState<BillingSubscriptionResponse | null>(null);
  const [plans, setPlans] = useState<BillingPlansResponse | null>(null);
  const [entitlements, setEntitlements] = useState<BillingEntitlementsResponse | null>(null);
  const [usage, setUsage] = useState<BillingUsageResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    void loadBillingState();
  }, []);

  async function loadBillingState() {
    setLoading(true);
    setError(null);

    try {
      const [sessionResponse, currentResponse] = await Promise.all([
        apiFetch<SessionResponse>('/auth/session'),
        apiFetch<CurrentOrganizationResponse>('/organizations/current')
      ]);

      setSessionEmail(sessionResponse.user.email);
      setCurrentOrganization(currentResponse);

      if (!currentResponse.organization) {
        setSubscription(null);
        setPlans(null);
        setEntitlements(null);
        setUsage(null);
        return;
      }

      const [subscriptionResponse, plansResponse, entitlementsResponse, usageResponse] =
        await Promise.all([
          apiFetch<BillingSubscriptionResponse>('/billing/subscription'),
          apiFetch<BillingPlansResponse>('/billing/plans'),
          apiFetch<BillingEntitlementsResponse>('/billing/entitlements'),
          apiFetch<BillingUsageResponse>('/billing/usage')
        ]);

      setSubscription(subscriptionResponse);
      setPlans(plansResponse);
      setEntitlements(entitlementsResponse);
      setUsage(usageResponse);
    } catch (requestError) {
      setError(getErrorMessage(requestError));
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="page-shell">
      <PageHeader
        eyebrow="Phase 9.2"
        title="Billing state"
        description={
          <p>
            Billing remains intentionally simple for MVP. The UI is read-only for organization
            users and reflects the current subscription, derived entitlement state, usage summary,
            and plan catalog owned by the API.
          </p>
        }
      />

      {!loading && entitlements ? (
        <SectionCard title="Access mode">
          <div className="detail-list">
            <p>
              <strong>Write access:</strong>{' '}
              <StatusBadge
                status={entitlements.entitlements.access_active ? 'active' : 'suspended'}
                tone={entitlements.entitlements.access_active ? 'positive' : 'danger'}
              />
            </p>
            <p>
              {entitlements.entitlements.access_active
                ? 'Organization writes are currently enabled. Historical reads continue under the existing RBAC policy.'
                : `Organization writes are currently disabled. Blocking reason: ${entitlements.entitlements.blocking_reason ?? 'none'}. Historical reads remain available under the existing RBAC policy.`}
            </p>
          </div>
        </SectionCard>
      ) : null}

      <div className="panel-grid">
        <SectionCard title="Session" dense>
          {loading ? (
            <LoadingState label="Loading session..." />
          ) : (
            <>
              <p>{sessionEmail ?? 'No authenticated API session.'}</p>
              <p className="panel__muted">
                Current role: {currentOrganization?.membership?.role ?? 'No active organization'}
              </p>
            </>
          )}
        </SectionCard>

        <SectionCard title="Current organization" dense>
          {loading ? <LoadingState label="Loading organization..." /> : null}
          {!loading && currentOrganization?.organization ? (
            <div className="detail-list">
              <p>{currentOrganization.organization.name}</p>
              <p>Billing reads are limited to owner and admin memberships.</p>
            </div>
          ) : null}
          {!loading && !currentOrganization?.organization ? (
            <EmptyState
              title="No active organization"
              description="Billing screens need an active organization selection on the current session."
            />
          ) : null}
        </SectionCard>
      </div>

      <div className="panel-grid">
        <SectionCard title="Subscription">
          {loading ? <LoadingState label="Loading subscription..." /> : null}
          {!loading && subscription?.subscription ? (
            <dl className="detail-list">
              <div>
                <dt>Status</dt>
                <dd>
                  <StatusBadge status={subscription.subscription.status} />
                </dd>
              </div>
              <div>
                <dt>Plan</dt>
                <dd>{subscription.subscription.plan.name}</dd>
              </div>
              <div>
                <dt>Plan code</dt>
                <dd>{subscription.subscription.plan.code}</dd>
              </div>
              <div>
                <dt>Subscription ID</dt>
                <dd>{subscription.subscription.id}</dd>
              </div>
              <div>
                <dt>Trial start</dt>
                <dd>{formatValue(subscription.subscription.trial_starts_at)}</dd>
              </div>
              <div>
                <dt>Trial end</dt>
                <dd>{formatValue(subscription.subscription.trial_ends_at)}</dd>
              </div>
              <div>
                <dt>Current period start</dt>
                <dd>{formatValue(subscription.subscription.current_period_starts_at)}</dd>
              </div>
              <div>
                <dt>Current period end</dt>
                <dd>{formatValue(subscription.subscription.current_period_ends_at)}</dd>
              </div>
              <div>
                <dt>Suspended at</dt>
                <dd>{formatValue(subscription.subscription.suspended_at)}</dd>
              </div>
              <div>
                <dt>Cancelled at</dt>
                <dd>{formatValue(subscription.subscription.cancelled_at)}</dd>
              </div>
              <div>
                <dt>Expired at</dt>
                <dd>{formatValue(subscription.subscription.expired_at)}</dd>
              </div>
            </dl>
          ) : null}
          {!loading && subscription && !subscription.subscription ? (
            <EmptyState
              title="No subscription record"
              description="This organization currently exposes the legacy no-subscription diagnostic state."
            />
          ) : null}
        </SectionCard>

        <SectionCard title="Entitlements">
          {loading ? <LoadingState label="Loading entitlements..." /> : null}
          {!loading && entitlements ? (
            <dl className="detail-list">
              <div>
                <dt>Access active</dt>
                <dd>{entitlements.entitlements.access_active ? 'yes' : 'no'}</dd>
              </div>
              <div>
                <dt>Blocking reason</dt>
                <dd>{entitlements.entitlements.blocking_reason ?? 'none'}</dd>
              </div>
              <div>
                <dt>Subscription status</dt>
                <dd>{entitlements.entitlements.subscription_status ?? 'n/a'}</dd>
              </div>
              <div>
                <dt>Plan</dt>
                <dd>{entitlements.entitlements.plan?.name ?? 'n/a'}</dd>
              </div>
              <div>
                <dt>Derived at</dt>
                <dd>{formatValue(entitlements.entitlements.derived_at)}</dd>
              </div>
              <div>
                <dt>Features</dt>
                <dd>{entitlements.entitlements.features.length}</dd>
              </div>
            </dl>
          ) : null}
        </SectionCard>
      </div>

      <div className="panel-grid">
        <SectionCard
          title="Usage"
          description="Usage remains informational only and is not a billing meter in MVP."
        >
          {loading ? <LoadingState label="Loading usage..." /> : null}
          {!loading && usage ? (
            <dl className="detail-list">
              <div>
                <dt>Metered billing enabled</dt>
                <dd>{usage.usage.metered_billing_enabled ? 'yes' : 'no'}</dd>
              </div>
              <div>
                <dt>Tracked items</dt>
                <dd>{usage.usage.items.length}</dd>
              </div>
              <div>
                <dt>Measured at</dt>
                <dd>{formatValue(usage.usage.measured_at)}</dd>
              </div>
              <div>
                <dt>Usage model</dt>
                <dd>Informational only</dd>
              </div>
              <div>
                <dt>Subscription ID</dt>
                <dd>{usage.usage.subscription_id ?? 'n/a'}</dd>
              </div>
              <div>
                <dt>Plan ID</dt>
                <dd>{usage.usage.plan_id ?? 'n/a'}</dd>
              </div>
            </dl>
          ) : null}
        </SectionCard>

        <SectionCard title="Plan catalog" description="Shared platform plans remain read-only to tenant users.">
          {loading ? <LoadingState label="Loading plans..." /> : null}
          {!loading && plans ? (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Name</th>
                    <th>Code</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {plans.plans.map((plan) => (
                    <tr key={plan.id}>
                      <td>{plan.name}</td>
                      <td>{plan.code}</td>
                      <td>
                        <StatusBadge status={plan.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : null}
        </SectionCard>
      </div>

      {error ? <ErrorState message={error} /> : null}
    </main>
  );
}

function formatValue(value: string | null) {
  if (!value) {
    return 'n/a';
  }

  return value.slice(0, 19).replace('T', ' ');
}
