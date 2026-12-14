'use client';
import { Finance } from '../../components/Finance';
import { CreditCard } from 'lucide-react';

import { useEffect, useState } from 'react';
import type {
  BillingEntitlementsResponse,
  BillingPlansResponse,
  BillingSubscriptionResponse,
  BillingUsageResponse,
  CurrentOrganizationResponse,
} from '@meridian/contracts';
import { EmptyState } from '../../components/EmptyState';

import { LoadingState } from '../../components/LoadingState';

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
  const [currentOrganization, setCurrentOrganization] =
    useState<CurrentOrganizationResponse | null>(null);
  const [subscription, setSubscription] =
    useState<BillingSubscriptionResponse | null>(null);
  const [plans, setPlans] = useState<BillingPlansResponse | null>(null);
  const [entitlements, setEntitlements] =
    useState<BillingEntitlementsResponse | null>(null);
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
        apiFetch<CurrentOrganizationResponse>('/organizations/current'),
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

      const [
        subscriptionResponse,
        plansResponse,
        entitlementsResponse,
        usageResponse,
      ] = await Promise.all([
        apiFetch<BillingSubscriptionResponse>('/billing/subscription'),
        apiFetch<BillingPlansResponse>('/billing/plans'),
        apiFetch<BillingEntitlementsResponse>('/billing/entitlements'),
        apiFetch<BillingUsageResponse>('/billing/usage'),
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
    <Finance
      icon={CreditCard}
      title="Plan and billing"
      description="Review subscription dates, usage and available plans."
      error={error}
      needsOrg={
        !loading && !!sessionEmail && !currentOrganization?.organization
      }
    >
      {' '}
      {!loading && entitlements ? (
        <div className="planBanner">
          <div>
            Current plan
            <h2>
              {subscription?.subscription?.plan.name ?? 'No subscription'}
            </h2>
          </div>
          <div>
            Write access{' '}
            <StatusBadge
              status={
                entitlements.entitlements.access_active ? 'active' : 'suspended'
              }
            />
            {!entitlements.entitlements.access_active && (
              <p>{entitlements.entitlements.blocking_reason}</p>
            )}
          </div>
          <div>
            Features<strong>{entitlements.entitlements.features.length}</strong>
          </div>
          <div>
            Tracked items<strong>{usage?.usage.items.length ?? '—'}</strong>
          </div>
        </div>
      ) : null}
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
                <dd>
                  {formatValue(subscription.subscription.trial_starts_at)}
                </dd>
              </div>
              <div>
                <dt>Trial end</dt>
                <dd>{formatValue(subscription.subscription.trial_ends_at)}</dd>
              </div>
              <div>
                <dt>Current period start</dt>
                <dd>
                  {formatValue(
                    subscription.subscription.current_period_starts_at
                  )}
                </dd>
              </div>
              <div>
                <dt>Current period end</dt>
                <dd>
                  {formatValue(
                    subscription.subscription.current_period_ends_at
                  )}
                </dd>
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
              description="This organization has no subscription."
            />
          ) : null}
        </SectionCard>

        <SectionCard title="Entitlements">
          {loading ? <LoadingState label="Loading entitlements..." /> : null}
          {!loading && entitlements ? (
            <dl className="detail-list">
              <div>
                <dt>Access active</dt>
                <dd>
                  {entitlements.entitlements.access_active ? 'yes' : 'no'}
                </dd>
              </div>
              <div>
                <dt>Blocking reason</dt>
                <dd>{entitlements.entitlements.blocking_reason ?? 'none'}</dd>
              </div>
              <div>
                <dt>Subscription status</dt>
                <dd>
                  {entitlements.entitlements.subscription_status ?? 'n/a'}
                </dd>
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
        <SectionCard title="Usage" description="Usage is for reference only.">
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

        <SectionCard
          title="Plan catalog"
          description="Plans available across Meridian."
        >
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
                      <td>
                        {plan.name}{' '}
                        {plan.id === subscription?.subscription?.plan.id && (
                          <StatusBadge status="Current" tone="info" />
                        )}
                      </td>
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
    </Finance>
  );
}

function formatValue(value: string | null) {
  if (!value) {
    return '—';
  }

  return value.slice(0, 19).replace('T', ' ') + ' UTC';
}
