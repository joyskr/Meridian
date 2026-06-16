import assert from 'node:assert/strict';
import { createAuthTestContext } from '../helpers/auth-test-context.mjs';
import {
  createOrganization,
  createVerifiedUser,
  loginAgent
} from '../helpers/membership-scenarios.mjs';
import { patchBillingSubscription } from '../helpers/billing-scenarios.mjs';

const context = await createAuthTestContext({
  PLATFORM_ADMIN_EMAILS: 'platform-owner-billing-gating-integration@example.com'
});

try {
  await createVerifiedUser(context, 'platform-owner-billing-gating-integration@example.com');
  const { agent } = await loginAgent(context, 'platform-owner-billing-gating-integration@example.com');
  await createOrganization(agent, 'Billing Gating Integration Agency');

  const activeAdvertiser = await agent.post('/advertisers').send({
    name: 'Billing Gating Active Advertiser'
  });
  assert.equal(activeAdvertiser.status, 201);

  const activeSubscription = await agent.get('/billing/subscription');
  assert.equal(activeSubscription.status, 200);
  assert.equal(activeSubscription.body.subscription.status, 'trialing');

  const usage = await agent.get('/billing/usage');
  assert.equal(usage.status, 200);
  assert.equal(usage.body.usage.metered_billing_enabled, false);
  assert.deepEqual(usage.body.usage.items, []);

  const suspendedPatch = await patchBillingSubscription(agent, {
    status: 'suspended'
  });
  assert.equal(suspendedPatch.status, 200);

  const suspendedWrite = await agent.post('/publishers').send({
    name: 'Billing Gating Suspended Publisher'
  });
  assert.equal(suspendedWrite.status, 403);
  assert.equal(suspendedWrite.body.error.code, 'billing_subscription_suspended');
  assert.deepEqual(suspendedWrite.body.error.details, {
    subscription_status: 'suspended',
    blocking_reason: 'suspended'
  });

  const historicalAdvertisers = await agent.get('/advertisers');
  assert.equal(historicalAdvertisers.status, 200);
  assert.deepEqual(
    historicalAdvertisers.body.advertisers.map((item) => item.name),
    ['Billing Gating Active Advertiser']
  );

  const activePatch = await patchBillingSubscription(agent, {
    status: 'active',
    current_period_starts_at: '2099-03-01T00:00:00Z',
    current_period_ends_at: '2099-03-31T00:00:00Z'
  });
  assert.equal(activePatch.status, 200);

  const cancelledPatch = await patchBillingSubscription(agent, {
    status: 'cancelled',
    current_period_ends_at: '2099-03-15T00:00:00Z'
  });
  assert.equal(cancelledPatch.status, 200);

  const cancelledWrite = await agent.post('/publishers').send({
    name: 'Billing Gating Cancelled Publisher'
  });
  assert.equal(cancelledWrite.status, 201);

  const expiredPatch = await patchBillingSubscription(agent, {
    status: 'expired'
  });
  assert.equal(expiredPatch.status, 200);

  const expiredWrite = await agent.post('/advertisers').send({
    name: 'Billing Gating Expired Advertiser'
  });
  assert.equal(expiredWrite.status, 403);
  assert.equal(expiredWrite.body.error.code, 'billing_subscription_expired');
  assert.deepEqual(expiredWrite.body.error.details, {
    subscription_status: 'expired',
    blocking_reason: 'expired'
  });

  const historicalPublishers = await agent.get('/publishers');
  assert.equal(historicalPublishers.status, 200);
  assert.deepEqual(
    historicalPublishers.body.publishers.map((item) => item.name),
    ['Billing Gating Cancelled Publisher']
  );

  console.log('billing gating integration checks passed');
} finally {
  await context.close();
}
