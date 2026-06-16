import assert from 'node:assert/strict';
import { createAuthTestContext } from '../helpers/auth-test-context.mjs';
import {
  createOrganization,
  createVerifiedUser,
  loginAgent
} from '../helpers/membership-scenarios.mjs';
import { patchBillingSubscription } from '../helpers/billing-scenarios.mjs';

const context = await createAuthTestContext({
  PLATFORM_ADMIN_EMAILS: 'platform-owner-billing-entitlement-e2e@example.com'
});

try {
  await createVerifiedUser(context, 'platform-owner-billing-entitlement-e2e@example.com');
  const { agent } = await loginAgent(context, 'platform-owner-billing-entitlement-e2e@example.com');
  await createOrganization(agent, 'Billing Entitlement E2E Agency');

  const activeWrite = await agent.post('/advertisers').send({
    name: 'Billing Entitlement Active Advertiser'
  });
  assert.equal(activeWrite.status, 201);

  const suspendedPatch = await patchBillingSubscription(agent, {
    status: 'suspended'
  });
  assert.equal(suspendedPatch.status, 200);

  const suspendedDenied = await agent.post('/publishers').send({
    name: 'Billing Entitlement Suspended Publisher'
  });
  assert.equal(suspendedDenied.status, 403);
  assert.equal(suspendedDenied.body.error.code, 'billing_subscription_suspended');

  const historicalActiveRead = await agent.get('/advertisers');
  assert.equal(historicalActiveRead.status, 200);
  assert.deepEqual(
    historicalActiveRead.body.advertisers.map((item) => item.name),
    ['Billing Entitlement Active Advertiser']
  );

  const reactivatedPatch = await patchBillingSubscription(agent, {
    status: 'active',
    current_period_starts_at: '2099-04-01T00:00:00Z',
    current_period_ends_at: '2099-04-30T00:00:00Z'
  });
  assert.equal(reactivatedPatch.status, 200);

  const expiredPatch = await patchBillingSubscription(agent, {
    status: 'expired'
  });
  assert.equal(expiredPatch.status, 200);

  const expiredDenied = await agent.post('/advertisers').send({
    name: 'Billing Entitlement Expired Advertiser'
  });
  assert.equal(expiredDenied.status, 403);
  assert.equal(expiredDenied.body.error.code, 'billing_subscription_expired');

  const historicalExpiredRead = await agent.get('/advertisers');
  assert.equal(historicalExpiredRead.status, 200);
  assert.deepEqual(
    historicalExpiredRead.body.advertisers.map((item) => item.name),
    ['Billing Entitlement Active Advertiser']
  );

  const billingReads = await Promise.all([
    agent.get('/billing/subscription'),
    agent.get('/billing/entitlements'),
    agent.get('/billing/usage')
  ]);
  assert.deepEqual(
    billingReads.map((response) => response.status),
    [200, 200, 200]
  );

  console.log('billing entitlement gating e2e checks passed');
} finally {
  await context.close();
}
