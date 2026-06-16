import assert from 'node:assert/strict';
import { createAuthTestContext } from '../helpers/auth-test-context.mjs';
import {
  createOrganization,
  createVerifiedUser,
  loginAgent
} from '../helpers/membership-scenarios.mjs';
import { patchBillingSubscription } from '../helpers/billing-scenarios.mjs';

const context = await createAuthTestContext({
  PLATFORM_ADMIN_EMAILS: 'platform-owner-billing-golden@example.com'
});

try {
  await createVerifiedUser(context, 'platform-owner-billing-golden@example.com');
  const { agent } = await loginAgent(context, 'platform-owner-billing-golden@example.com');

  const activeOrganization = await createOrganization(agent, 'Billing Golden Active Agency');
  const activeEntitlements = await agent.get('/billing/entitlements');
  const activeWrite = await agent.post('/advertisers').send({
    name: 'Billing Golden Active Advertiser'
  });

  const trialingOrganization = await createOrganization(agent, 'Billing Golden Trialing Agency');
  await patchBillingSubscription(agent, {
    status: 'trialing',
    trial_starts_at: '2099-01-01T00:00:00Z',
    trial_ends_at: '2099-01-31T00:00:00Z'
  });
  const trialingEntitlements = await agent.get('/billing/entitlements');

  const endedTrialOrganization = await createOrganization(agent, 'Billing Golden Ended Trial Agency');
  await patchBillingSubscription(agent, {
    status: 'trialing',
    trial_starts_at: '2000-01-01T00:00:00Z',
    trial_ends_at: '2000-01-31T00:00:00Z'
  });
  const endedTrialEntitlements = await agent.get('/billing/entitlements');
  const endedTrialWrite = await agent.post('/advertisers').send({
    name: 'Billing Golden Ended Trial Advertiser'
  });

  const cancelledOrganization = await createOrganization(agent, 'Billing Golden Cancelled Agency');
  await patchBillingSubscription(agent, {
    status: 'active',
    current_period_starts_at: '2099-02-01T00:00:00Z',
    current_period_ends_at: '2099-02-28T00:00:00Z'
  });
  await patchBillingSubscription(agent, {
    status: 'cancelled',
    current_period_ends_at: '2099-02-10T00:00:00Z'
  });
  const cancelledEntitlements = await agent.get('/billing/entitlements');
  const cancelledWrite = await agent.post('/publishers').send({
    name: 'Billing Golden Cancelled Publisher'
  });

  const suspendedOrganization = await createOrganization(agent, 'Billing Golden Suspended Agency');
  await patchBillingSubscription(agent, {
    status: 'suspended'
  });
  const suspendedEntitlements = await agent.get('/billing/entitlements');
  const suspendedWrite = await agent.post('/advertisers').send({
    name: 'Billing Golden Suspended Advertiser'
  });

  const expiredOrganization = await createOrganization(agent, 'Billing Golden Expired Agency');
  await patchBillingSubscription(agent, {
    status: 'expired'
  });
  const expiredEntitlements = await agent.get('/billing/entitlements');
  const expiredWrite = await agent.post('/advertisers').send({
    name: 'Billing Golden Expired Advertiser'
  });

  const golden = {
    active: summarizeEntitlements(activeOrganization.organization.id, activeEntitlements, activeWrite),
    trialing: summarizeEntitlements(trialingOrganization.organization.id, trialingEntitlements, null),
    ended_trial: summarizeEntitlements(
      endedTrialOrganization.organization.id,
      endedTrialEntitlements,
      endedTrialWrite
    ),
    cancelled: summarizeEntitlements(
      cancelledOrganization.organization.id,
      cancelledEntitlements,
      cancelledWrite
    ),
    suspended: summarizeEntitlements(
      suspendedOrganization.organization.id,
      suspendedEntitlements,
      suspendedWrite
    ),
    expired: summarizeEntitlements(
      expiredOrganization.organization.id,
      expiredEntitlements,
      expiredWrite
    )
  };

  assert.deepEqual(golden, {
    active: {
      organization_id: activeOrganization.organization.id,
      subscription_status: 'trialing',
      access_active: true,
      blocking_reason: null,
      write_status: 201,
      write_code: null
    },
    trialing: {
      organization_id: trialingOrganization.organization.id,
      subscription_status: 'trialing',
      access_active: true,
      blocking_reason: null,
      write_status: null,
      write_code: null
    },
    ended_trial: {
      organization_id: endedTrialOrganization.organization.id,
      subscription_status: 'trialing',
      access_active: false,
      blocking_reason: 'trial_ended',
      write_status: 403,
      write_code: 'billing_trial_ended'
    },
    cancelled: {
      organization_id: cancelledOrganization.organization.id,
      subscription_status: 'cancelled',
      access_active: true,
      blocking_reason: null,
      write_status: 201,
      write_code: null
    },
    suspended: {
      organization_id: suspendedOrganization.organization.id,
      subscription_status: 'suspended',
      access_active: false,
      blocking_reason: 'suspended',
      write_status: 403,
      write_code: 'billing_subscription_suspended'
    },
    expired: {
      organization_id: expiredOrganization.organization.id,
      subscription_status: 'expired',
      access_active: false,
      blocking_reason: 'expired',
      write_status: 403,
      write_code: 'billing_subscription_expired'
    }
  });

  console.log('billing entitlement golden-data checks passed');
} finally {
  await context.close();
}

function summarizeEntitlements(organizationId, entitlementsResponse, writeResponse) {
  return {
    organization_id: organizationId,
    subscription_status: entitlementsResponse.body.entitlements.subscription_status,
    access_active: entitlementsResponse.body.entitlements.access_active,
    blocking_reason: entitlementsResponse.body.entitlements.blocking_reason,
    write_status: writeResponse ? writeResponse.status : null,
    write_code: writeResponse?.body?.error?.code ?? null
  };
}
