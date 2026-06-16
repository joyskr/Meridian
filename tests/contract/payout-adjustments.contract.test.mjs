import assert from 'node:assert/strict';
import { createAuthTestContext } from '../helpers/auth-test-context.mjs';
import { createOrganization, createVerifiedUser, loginAgent } from '../helpers/membership-scenarios.mjs';
import { createFinalizedPayoutBatchFixture } from '../helpers/payout-scenarios.mjs';

const context = await createAuthTestContext();

try {
  await createVerifiedUser(context, 'owner-payout-adjustment-contract@example.com');
  const { agent } = await loginAgent(context, 'owner-payout-adjustment-contract@example.com');
  await createOrganization(agent, 'Payout Adjustment Contract Agency');

  const fixture = await createFinalizedPayoutBatchFixture(context, agent, {
    advertiserName: 'Payout Adjustment Contract Advertiser',
    publisherName: 'Payout Adjustment Contract Publisher',
    offerName: 'Payout Adjustment Contract Offer',
    trackingSlug: 'payout-adjustment-contract-offer',
    redirectUrl: 'https://publisher.example/payout-adjustment-contract',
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

  const createResponse = await agent.post('/payout-adjustments').send({
    payout_id: payoutId,
    adjustment_type: 'positive',
    adjustment_amount: '1.00',
    reason: 'contract positive correction'
  });
  assert.equal(createResponse.status, 201);
  assert.deepEqual(Object.keys(createResponse.body).sort(), ['adjustment', 'payout']);
  assert.deepEqual(Object.keys(createResponse.body.adjustment).sort(), [
    'adjustment_amount',
    'adjustment_type',
    'batch_id',
    'conversion_id',
    'created_at',
    'created_by_membership_id',
    'id',
    'original_publisher_payout',
    'payout_id',
    'publisher_id',
    'reason'
  ]);
  assert.equal(createResponse.body.payout.effective_publisher_payout, '9.00');

  const listResponse = await agent.get('/payout-adjustments');
  assert.equal(listResponse.status, 200);
  assert.deepEqual(Object.keys(listResponse.body).sort(), ['adjustments']);

  const detailResponse = await agent.get(`/payout-adjustments/${createResponse.body.adjustment.id}`);
  assert.equal(detailResponse.status, 200);
  assert.deepEqual(Object.keys(detailResponse.body).sort(), ['adjustment']);

  console.log('payout adjustment contract checks passed');
} finally {
  await context.close();
}
