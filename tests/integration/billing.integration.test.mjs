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
  PLATFORM_ADMIN_EMAILS: 'platform-owner-billing-integration@example.com'
});

try {
  await createVerifiedUser(context, 'platform-owner-billing-integration@example.com');
  const { agent } = await loginAgent(context, 'platform-owner-billing-integration@example.com');
  const organization = await createOrganization(agent, 'Billing Integration Agency');

  await addOrganizationMember(context, {
    organizationId: organization.organization.id,
    email: 'admin-billing-integration@example.com',
    role: 'admin'
  });

  const fixture = await createBillingFixture(agent);
  assert.ok(fixture.secondaryPlan);

  const bootstrapSubscription = await agent.get('/billing/subscription');
  assert.equal(bootstrapSubscription.status, 200);
  assert.equal(bootstrapSubscription.body.subscription.organization_id, organization.organization.id);
  assert.equal(bootstrapSubscription.body.subscription.plan.id, 'pln_agency_starter');
  assert.equal(bootstrapSubscription.body.subscription.status, 'trialing');
  assert.ok(bootstrapSubscription.body.subscription.trial_starts_at);
  assert.ok(bootstrapSubscription.body.subscription.trial_ends_at);

  const patchTrial = await agent.patch('/billing/subscription').send({
    plan_id: fixture.secondaryPlan.id,
    status: 'trialing',
    trial_starts_at: '2099-03-01T00:00:00Z',
    trial_ends_at: '2099-03-31T00:00:00Z'
  });
  assert.equal(patchTrial.status, 200);
  assert.equal(patchTrial.body.subscription.status, 'trialing');
  assert.equal(patchTrial.body.subscription.plan.id, fixture.secondaryPlan.id);

  const repeatedSubscription = await agent.get('/billing/subscription');
  assert.equal(repeatedSubscription.status, 200);
  assert.equal(repeatedSubscription.body.subscription.id, patchTrial.body.subscription.id);
  assert.equal(repeatedSubscription.body.subscription.status, 'trialing');

  const subscriptionCount = await context.pool.query(
    'SELECT COUNT(*)::int AS count FROM subscriptions WHERE organization_id = $1',
    [organization.organization.id]
  );
  assert.equal(subscriptionCount.rows[0].count, 1);

  const trialEntitlements = await agent.get('/billing/entitlements');
  assert.equal(trialEntitlements.status, 200);
  assert.equal(trialEntitlements.body.entitlements.access_active, true);

  const patchActive = await agent.patch('/billing/subscription').send({
    status: 'active',
    current_period_starts_at: '2099-04-01T00:00:00Z',
    current_period_ends_at: '2099-04-30T00:00:00Z'
  });
  assert.equal(patchActive.status, 200);
  assert.equal(patchActive.body.subscription.status, 'active');

  const patchCancelled = await agent.patch('/billing/subscription').send({
    status: 'cancelled',
    current_period_ends_at: '2099-04-15T00:00:00Z'
  });
  assert.equal(patchCancelled.status, 200);
  assert.equal(patchCancelled.body.subscription.status, 'cancelled');

  const cancelledEntitlements = await agent.get('/billing/entitlements');
  assert.equal(cancelledEntitlements.status, 200);
  assert.equal(cancelledEntitlements.body.entitlements.access_active, true);
  assert.equal(cancelledEntitlements.body.entitlements.blocking_reason, null);

  const patchExpired = await agent.patch('/billing/subscription').send({
    status: 'expired'
  });
  assert.equal(patchExpired.status, 200);
  assert.equal(patchExpired.body.subscription.status, 'expired');

  const expiredEntitlements = await agent.get('/billing/entitlements');
  assert.equal(expiredEntitlements.status, 200);
  assert.equal(expiredEntitlements.body.entitlements.access_active, false);
  assert.equal(expiredEntitlements.body.entitlements.blocking_reason, 'expired');

  const usage = await agent.get('/billing/usage');
  assert.equal(usage.status, 200);
  assert.equal(usage.body.usage.metered_billing_enabled, false);
  assert.deepEqual(usage.body.usage.items, []);

  const legacyOrganization = await createOrganization(agent, 'Billing Legacy Integration Agency');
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
  assert.equal(legacyEntitlements.body.entitlements.access_active, false);
  assert.equal(legacyEntitlements.body.entitlements.blocking_reason, 'no_subscription');
  assert.equal(legacyEntitlements.body.entitlements.subscription_id, null);
  assert.equal(legacyEntitlements.body.entitlements.plan, null);
  assert.equal(legacyEntitlements.body.entitlements.subscription_status, null);

  const legacyUsage = await agent.get('/billing/usage');
  assert.equal(legacyUsage.status, 200);
  assert.equal(legacyUsage.body.usage.subscription_id, null);
  assert.equal(legacyUsage.body.usage.plan_id, null);
  assert.deepEqual(legacyUsage.body.usage.items, []);

  const legacyPatch = await agent.patch('/billing/subscription').send({
    status: 'active'
  });
  assert.equal(legacyPatch.status, 404);
  assert.equal(legacyPatch.body.error.code, 'billing_subscription_not_found');

  const auditRows = await context.pool.query(
    `SELECT action
     FROM audit_logs
     WHERE organization_id = $1
       AND entity_type = 'subscription'
     ORDER BY created_at ASC, id ASC`,
    [organization.organization.id]
  );
  assert.ok(auditRows.rows.length >= 5);

  console.log('billing integration checks passed');
} finally {
  await context.close();
}
