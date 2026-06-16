import assert from 'node:assert/strict';
import { createAuthTestContext } from '../helpers/auth-test-context.mjs';
import { createOrganization, createVerifiedUser, loginAgent } from '../helpers/membership-scenarios.mjs';

const context = await createAuthTestContext({
  PLATFORM_ADMIN_EMAILS: 'platform-owner-billing-contract@example.com'
});

try {
  await createVerifiedUser(context, 'platform-owner-billing-contract@example.com');
  const { agent } = await loginAgent(context, 'platform-owner-billing-contract@example.com');
  await createOrganization(agent, 'Billing Contract Agency');

  const bootstrapSubscription = await agent.get('/billing/subscription');
  assert.equal(bootstrapSubscription.status, 200);
  assert.deepEqual(Object.keys(bootstrapSubscription.body).sort(), ['subscription']);
  assert.equal(bootstrapSubscription.body.subscription.status, 'trialing');

  const plans = await agent.get('/billing/plans');
  assert.equal(plans.status, 200);
  assert.deepEqual(Object.keys(plans.body).sort(), ['plans']);
  assert.deepEqual(Object.keys(plans.body.plans[0]).sort(), [
    'code',
    'created_at',
    'description',
    'id',
    'name',
    'status',
    'updated_at'
  ]);

  const patchablePlan = plans.body.plans.find((plan) => plan.status === 'active');
  assert.ok(patchablePlan);

  const patchedSubscription = await agent.patch('/billing/subscription').send({
    plan_id: patchablePlan.id,
    status: 'trialing',
    trial_starts_at: '2099-05-01T00:00:00Z',
    trial_ends_at: '2099-05-31T00:00:00Z'
  });
  assert.equal(patchedSubscription.status, 200);
  assert.deepEqual(Object.keys(patchedSubscription.body).sort(), ['subscription']);

  const subscription = await agent.get('/billing/subscription');
  assert.equal(subscription.status, 200);
  assert.deepEqual(Object.keys(subscription.body).sort(), ['subscription']);
  assert.deepEqual(Object.keys(subscription.body.subscription).sort(), [
    'cancelled_at',
    'created_at',
    'current_period_ends_at',
    'current_period_starts_at',
    'expired_at',
    'id',
    'organization_id',
    'plan',
    'status',
    'suspended_at',
    'trial_ends_at',
    'trial_starts_at',
    'updated_at'
  ]);
  assert.deepEqual(Object.keys(subscription.body.subscription.plan).sort(), [
    'code',
    'description',
    'id',
    'name',
    'status'
  ]);

  const entitlements = await agent.get('/billing/entitlements');
  assert.equal(entitlements.status, 200);
  assert.deepEqual(Object.keys(entitlements.body).sort(), ['entitlements']);
  assert.deepEqual(Object.keys(entitlements.body.entitlements).sort(), [
    'access_active',
    'blocking_reason',
    'derived_at',
    'features',
    'organization_id',
    'plan',
    'subscription_id',
    'subscription_status'
  ]);
  assert.deepEqual(entitlements.body.entitlements.features, []);
  assert.equal(entitlements.body.entitlements.plan.status, 'active');

  const usage = await agent.get('/billing/usage');
  assert.equal(usage.status, 200);
  assert.deepEqual(Object.keys(usage.body).sort(), ['usage']);
  assert.deepEqual(Object.keys(usage.body.usage).sort(), [
    'items',
    'measured_at',
    'metered_billing_enabled',
    'organization_id',
    'plan_id',
    'subscription_id'
  ]);
  assert.deepEqual(usage.body.usage.items, []);

  const legacyOrganization = await createOrganization(agent, 'Billing Contract Legacy Agency');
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
  assert.equal(legacyEntitlements.body.entitlements.subscription_id, null);
  assert.equal(legacyEntitlements.body.entitlements.plan, null);
  assert.equal(legacyEntitlements.body.entitlements.subscription_status, null);
  assert.equal(legacyEntitlements.body.entitlements.blocking_reason, 'no_subscription');

  const legacyUsage = await agent.get('/billing/usage');
  assert.equal(legacyUsage.status, 200);
  assert.equal(legacyUsage.body.usage.subscription_id, null);
  assert.equal(legacyUsage.body.usage.plan_id, null);
  assert.deepEqual(legacyUsage.body.usage.items, []);

  console.log('billing contract checks passed');
} finally {
  await context.close();
}
