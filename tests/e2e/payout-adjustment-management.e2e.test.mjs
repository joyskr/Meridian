import assert from 'node:assert/strict';
import { createAuthTestContext } from '../helpers/auth-test-context.mjs';
import { createOrganization, createVerifiedUser, loginAgent } from '../helpers/membership-scenarios.mjs';
import { createFinalizedPayoutBatchFixture } from '../helpers/payout-scenarios.mjs';

const context = await createAuthTestContext();

try {
  await createVerifiedUser(context, 'owner-payout-adjustment-e2e@example.com');
  const { agent } = await loginAgent(context, 'owner-payout-adjustment-e2e@example.com');
  await createOrganization(agent, 'Payout Adjustment E2E Agency');

  const fixture = await createFinalizedPayoutBatchFixture(context, agent, {
    advertiserName: 'Payout Adjustment E2E Advertiser',
    publisherName: 'Payout Adjustment E2E Publisher',
    offerName: 'Payout Adjustment E2E Offer',
    trackingSlug: 'payout-adjustment-e2e-offer',
    redirectUrl: 'https://publisher.example/payout-adjustment-e2e',
    publisherTier: 'tier_4',
    tierSettings: {
      tier_1: 40,
      tier_2: 55,
      tier_3: 70,
      tier_4: 80
    }
  });

  await agent.post(`/payout-batches/${fixture.batch.id}/approve`);
  await agent.post(`/payout-batches/${fixture.batch.id}/export`);
  await agent.post(`/payout-batches/${fixture.batch.id}/reconcile`);

  const payoutId = fixture.batch.payouts[0].id;

  const createdAdjustment = await agent.post('/payout-adjustments').send({
    payout_id: payoutId,
    adjustment_type: 'positive',
    adjustment_amount: '3.00',
    reason: 'e2e correction'
  });
  assert.equal(createdAdjustment.status, 201);
  assert.equal(createdAdjustment.body.payout.effective_publisher_payout, '11.00');

  const batchDetail = await agent.get(`/payout-batches/${fixture.batch.id}`);
  assert.equal(batchDetail.status, 200);
  assert.equal(batchDetail.body.batch.original_publisher_total, '8.00');
  assert.equal(batchDetail.body.batch.effective_publisher_total, '11.00');
  assert.equal(batchDetail.body.batch.payouts[0].effective_publisher_payout, '11.00');

  const payoutDetail = await agent.get(`/payouts/${payoutId}`);
  assert.equal(payoutDetail.status, 200);
  assert.equal(payoutDetail.body.payout.adjustments.length, 1);

  console.log('payout adjustment e2e checks passed');
} finally {
  await context.close();
}
