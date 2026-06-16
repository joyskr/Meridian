import assert from 'node:assert/strict';
import { createAuthTestContext } from '../helpers/auth-test-context.mjs';
import { createOrganization, createVerifiedUser, loginAgent } from '../helpers/membership-scenarios.mjs';
import {
  createFinalizedPayoutBatchFixture
} from '../helpers/payout-scenarios.mjs';

const context = await createAuthTestContext();

try {
  await createVerifiedUser(context, 'owner-payout-adjustment-golden@example.com');
  const { agent } = await loginAgent(context, 'owner-payout-adjustment-golden@example.com');
  await createOrganization(agent, 'Payout Adjustment Golden Agency');

  const fixture = await createFinalizedPayoutBatchFixture(context, agent, {
    advertiserName: 'Payout Adjustment Golden Advertiser',
    publisherName: 'Payout Adjustment Golden Publisher',
    offerName: 'Payout Adjustment Golden Offer',
    trackingSlug: 'payout-adjustment-golden-offer',
    redirectUrl: 'https://publisher.example/payout-adjustment-golden',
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

  const positiveAdjustment = await agent.post('/payout-adjustments').send({
    payout_id: payoutId,
    adjustment_type: 'positive',
    adjustment_amount: '2.00',
    reason: 'golden positive correction'
  });
  assert.equal(positiveAdjustment.status, 201);

  const negativeAdjustment = await agent.post('/payout-adjustments').send({
    payout_id: payoutId,
    adjustment_type: 'negative',
    adjustment_amount: '0.50',
    reason: 'golden negative correction'
  });
  assert.equal(negativeAdjustment.status, 201);

  const payoutDetail = await agent.get(`/payouts/${payoutId}`);
  assert.equal(payoutDetail.status, 200);
  const batchDetail = await agent.get(`/payout-batches/${fixture.batch.id}`);
  assert.equal(batchDetail.status, 200);

  const goldenPayout = {
    payout_id: payoutDetail.body.payout.id,
    original_publisher_payout: payoutDetail.body.payout.original_publisher_payout,
    effective_publisher_payout: payoutDetail.body.payout.effective_publisher_payout,
    original_publisher_total: batchDetail.body.batch.original_publisher_total,
    effective_publisher_total: batchDetail.body.batch.effective_publisher_total,
    adjustment_types: payoutDetail.body.payout.adjustments.map((item) => item.adjustment_type),
    adjustment_amounts: payoutDetail.body.payout.adjustments.map((item) => item.adjustment_amount),
    payout_count: (await agent.get('/payout-batches?status=reconciled')).body.batches[0].payout_count
  };

  assert.deepEqual(goldenPayout, {
    payout_id: payoutDetail.body.payout.id,
    original_publisher_payout: '8.00',
    effective_publisher_payout: '9.50',
    original_publisher_total: '8.00',
    effective_publisher_total: '9.50',
    adjustment_types: ['positive', 'negative'],
    adjustment_amounts: ['2.00', '0.50'],
    payout_count: 1
  });

  const blockedReprocess = await agent.post(`/conversions/${fixture.conversions[0].id}/reprocess`);
  assert.equal(blockedReprocess.status, 422);
  assert.equal(blockedReprocess.body.error.code, 'conversion_reprocess_blocked_by_payout');

  const duplicateBatch = await agent.post('/payout-batches');
  assert.equal(duplicateBatch.status, 422);
  assert.equal(duplicateBatch.body.error.code, 'payout_batch_empty');

  console.log('payout adjustment golden-data checks passed');
} finally {
  await context.close();
}
