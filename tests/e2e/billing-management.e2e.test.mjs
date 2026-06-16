import assert from 'node:assert/strict';
import { createAuthTestContext } from '../helpers/auth-test-context.mjs';
import {
  addOrganizationMember,
  createOrganization,
  createVerifiedUser,
  loginAgent
} from '../helpers/membership-scenarios.mjs';
import { createBillingFixture } from '../helpers/billing-scenarios.mjs';

const context = await createAuthTestContext({
  PLATFORM_ADMIN_EMAILS: 'platform-owner-billing-e2e@example.com'
});

try {
  await createVerifiedUser(context, 'platform-owner-billing-e2e@example.com');
  const { agent } = await loginAgent(context, 'platform-owner-billing-e2e@example.com');
  const organization = await createOrganization(agent, 'Billing E2E Agency');

  await addOrganizationMember(context, {
    organizationId: organization.organization.id,
    email: 'admin-billing-e2e@example.com',
    role: 'admin'
  });

  const fixture = await createBillingFixture(agent);
  assert.ok(fixture.secondaryPlan);

  const adminAgent = (await loginAgent(context, 'admin-billing-e2e@example.com')).agent;
  await adminAgent.post('/organizations/select-active').send({
    organization_id: organization.organization.id
  });
  const adminPlans = await adminAgent.get('/billing/plans');
  assert.equal(adminPlans.status, 200);

  const bootstrapSubscription = await agent.get('/billing/subscription');
  assert.equal(bootstrapSubscription.status, 200);
  assert.equal(bootstrapSubscription.body.subscription.plan.id, 'pln_agency_starter');
  assert.equal(bootstrapSubscription.body.subscription.status, 'trialing');
  assert.ok(bootstrapSubscription.body.subscription.trial_starts_at);
  assert.ok(bootstrapSubscription.body.subscription.trial_ends_at);

  const trialPatch = await agent.patch('/billing/subscription').send({
    plan_id: fixture.secondaryPlan.id,
    status: 'trialing',
    trial_starts_at: '2099-08-01T00:00:00Z',
    trial_ends_at: '2099-08-31T00:00:00Z'
  });
  assert.equal(trialPatch.status, 200);
  assert.equal(trialPatch.body.subscription.status, 'trialing');

  const subscription = await agent.get('/billing/subscription');
  assert.equal(subscription.status, 200);
  assert.equal(subscription.body.subscription.id, trialPatch.body.subscription.id);
  assert.equal(subscription.body.subscription.status, 'trialing');

  const trialEntitlements = await agent.get('/billing/entitlements');
  assert.equal(trialEntitlements.status, 200);
  assert.equal(trialEntitlements.body.entitlements.access_active, true);

  const activePatch = await agent.patch('/billing/subscription').send({
    status: 'active',
    current_period_starts_at: '2099-09-01T00:00:00Z',
    current_period_ends_at: '2099-09-30T00:00:00Z'
  });
  assert.equal(activePatch.status, 200);
  assert.equal(activePatch.body.subscription.status, 'active');

  const cancelledPatch = await agent.patch('/billing/subscription').send({
    status: 'cancelled',
    current_period_ends_at: '2099-09-15T00:00:00Z'
  });
  assert.equal(cancelledPatch.status, 200);
  assert.equal(cancelledPatch.body.subscription.status, 'cancelled');

  const cancelledEntitlements = await agent.get('/billing/entitlements');
  assert.equal(cancelledEntitlements.status, 200);
  assert.equal(cancelledEntitlements.body.entitlements.access_active, true);

  const expiredPatch = await agent.patch('/billing/subscription').send({
    status: 'expired'
  });
  assert.equal(expiredPatch.status, 200);
  assert.equal(expiredPatch.body.subscription.status, 'expired');

  const expiredEntitlements = await agent.get('/billing/entitlements');
  assert.equal(expiredEntitlements.status, 200);
  assert.equal(expiredEntitlements.body.entitlements.access_active, false);
  assert.equal(expiredEntitlements.body.entitlements.blocking_reason, 'expired');

  const usage = await agent.get('/billing/usage');
  assert.equal(usage.status, 200);
  assert.equal(usage.body.usage.metered_billing_enabled, false);
  assert.deepEqual(usage.body.usage.items, []);

  const legacyOrganization = await createOrganization(agent, 'Billing E2E Legacy Agency');
  await context.pool.query('DELETE FROM subscriptions WHERE organization_id = $1', [
    legacyOrganization.organization.id
  ]);
  await agent.post('/organizations/select-active').send({
    organization_id: legacyOrganization.organization.id
  });

  const legacySubscription = await agent.get('/billing/subscription');
  assert.equal(legacySubscription.status, 200);
  assert.equal(legacySubscription.body.subscription, null);

  const legacyEntitlements = await agent.get('/billing/entitlements');
  assert.equal(legacyEntitlements.status, 200);
  assert.equal(legacyEntitlements.body.entitlements.blocking_reason, 'no_subscription');
  assert.equal(legacyEntitlements.body.entitlements.subscription_id, null);

  const legacyUsage = await agent.get('/billing/usage');
  assert.equal(legacyUsage.status, 200);
  assert.equal(legacyUsage.body.usage.subscription_id, null);
  assert.equal(legacyUsage.body.usage.plan_id, null);

  const legacyPatch = await agent.patch('/billing/subscription').send({
    status: 'active'
  });
  assert.equal(legacyPatch.status, 404);
  assert.equal(legacyPatch.body.error.code, 'billing_subscription_not_found');

  console.log('billing management e2e checks passed');
} finally {
  await context.close();
}
