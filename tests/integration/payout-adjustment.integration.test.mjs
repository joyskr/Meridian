import assert from 'node:assert/strict';
import { createAuthTestContext } from '../helpers/auth-test-context.mjs';
import { createOrganization, createVerifiedUser, loginAgent } from '../helpers/membership-scenarios.mjs';
import { createFinalizedPayoutBatchFixture } from '../helpers/payout-scenarios.mjs';

const context = await createAuthTestContext();

try {
  await createVerifiedUser(context, 'owner-payout-adjustment-integration@example.com');
  const { agent } = await loginAgent(context, 'owner-payout-adjustment-integration@example.com');
  await createOrganization(agent, 'Payout Adjustment Integration Agency');

  const fixture = await createFinalizedPayoutBatchFixture(context, agent, {
    advertiserName: 'Payout Adjustment Integration Advertiser',
    publisherName: 'Payout Adjustment Integration Publisher',
    offerName: 'Payout Adjustment Integration Offer',
    trackingSlug: 'payout-adjustment-integration-offer',
    redirectUrl: 'https://publisher.example/payout-adjustment-integration',
    publisherTier: 'tier_4',
    tierSettings: {
      tier_1: 40,
      tier_2: 55,
      tier_3: 70,
      tier_4: 80
    },
    conversionCount: 2
  });

  const draftBatchId = fixture.batch.id;
  const draftPayoutId = fixture.batch.payouts[0].id;

  const draftAdjustmentAttempt = await agent.post('/payout-adjustments').send({
    payout_id: draftPayoutId,
    adjustment_type: 'positive',
    adjustment_amount: '1.00',
    reason: 'draft batches should reject adjustments'
  });
  assert.equal(draftAdjustmentAttempt.status, 422);
  assert.equal(draftAdjustmentAttempt.body.error.code, 'payout_adjustment_draft_batch_forbidden');

  const draftAdjustmentCount = await context.pool.query(
    `SELECT COUNT(*)::int AS count
     FROM payout_adjustments
     WHERE payout_id = $1`,
    [draftPayoutId]
  );
  assert.equal(draftAdjustmentCount.rows[0].count, 0);

  const deleteDraft = await agent.delete(`/payout-batches/${draftBatchId}`);
  assert.equal(deleteDraft.status, 204);

  const adjustmentsAfterDelete = await context.pool.query(
    `SELECT COUNT(*)::int AS count
     FROM payout_adjustments
     WHERE batch_id = $1`,
    [draftBatchId]
  );
  assert.equal(adjustmentsAfterDelete.rows[0].count, 0);

  const recreatedBatch = await agent.post('/payout-batches');
  assert.equal(recreatedBatch.status, 201);

  const batchId = recreatedBatch.body.batch.id;
  const payoutIdA = recreatedBatch.body.batch.payouts[0].id;
  const payoutIdB = recreatedBatch.body.batch.payouts[1].id;

  const approved = await agent.post(`/payout-batches/${batchId}/approve`);
  assert.equal(approved.status, 200);

  const approvedPositive = await agent.post('/payout-adjustments').send({
    payout_id: payoutIdA,
    adjustment_type: 'positive',
    adjustment_amount: '1.25',
    reason: 'integration positive correction'
  });
  assert.equal(approvedPositive.status, 201);
  assert.match(approvedPositive.body.adjustment.id, /^adj_/);
  assert.equal(approvedPositive.body.adjustment.adjustment_amount, '1.25');
  assert.equal(approvedPositive.body.payout.effective_publisher_payout, '9.25');
  assert.equal(approvedPositive.body.payout.adjustments.length, 1);

  const exported = await agent.post(`/payout-batches/${batchId}/export`);
  assert.equal(exported.status, 200);

  const exportedNegative = await agent.post('/payout-adjustments').send({
    payout_id: payoutIdA,
    adjustment_type: 'negative',
    adjustment_amount: '0.25',
    reason: 'integration negative correction'
  });
  assert.equal(exportedNegative.status, 201);
  assert.equal(exportedNegative.body.payout.effective_publisher_payout, '9.00');
  assert.equal(exportedNegative.body.payout.adjustments.length, 2);

  const reconciled = await agent.post(`/payout-batches/${batchId}/reconcile`);
  assert.equal(reconciled.status, 200);

  const reconciledNegative = await agent.post('/payout-adjustments').send({
    payout_id: payoutIdB,
    adjustment_type: 'negative',
    adjustment_amount: '0.50',
    reason: 'integration reconciled correction'
  });
  assert.equal(reconciledNegative.status, 201);
  assert.equal(reconciledNegative.body.payout.effective_publisher_payout, '7.50');
  assert.equal(reconciledNegative.body.payout.adjustments.length, 1);

  const adjustmentList = await agent.get(`/payout-adjustments?payout_id=${payoutIdA}`);
  assert.equal(adjustmentList.status, 200);
  assert.equal(adjustmentList.body.adjustments.length, 2);

  const adjustmentDetail = await agent.get(`/payout-adjustments/${approvedPositive.body.adjustment.id}`);
  assert.equal(adjustmentDetail.status, 200);
  assert.equal(adjustmentDetail.body.adjustment.reason, 'integration positive correction');

  const payoutDetail = await agent.get(`/payouts/${payoutIdA}`);
  assert.equal(payoutDetail.status, 200);
  assert.equal(payoutDetail.body.payout.original_publisher_payout, '8.00');
  assert.equal(payoutDetail.body.payout.effective_publisher_payout, '9.00');
  assert.equal(payoutDetail.body.payout.adjustments.length, 2);

  const batchDetail = await agent.get(`/payout-batches/${batchId}`);
  assert.equal(batchDetail.status, 200);
  assert.equal(batchDetail.body.batch.payouts[0].effective_publisher_payout, '9.00');
  assert.equal(batchDetail.body.batch.payouts[1].effective_publisher_payout, '7.50');
  assert.equal(batchDetail.body.batch.original_publisher_total, '16.00');
  assert.equal(batchDetail.body.batch.effective_publisher_total, '16.50');

  const batchList = await agent.get('/payout-batches?status=all');
  assert.equal(batchList.status, 200);
  assert.equal(batchList.body.batches[0].original_publisher_total, '16.00');
  assert.equal(batchList.body.batches[0].effective_publisher_total, '16.50');

  const invalidPayload = await agent.post('/payout-adjustments').send({
    payout_id: payoutIdA,
    adjustment_type: 'positive',
    reason: 'missing amount'
  });
  assert.equal(invalidPayload.status, 400);

  const payoutNotFound = await agent.post('/payout-adjustments').send({
    payout_id: 'pay_missing',
    adjustment_type: 'positive',
    adjustment_amount: '1.00',
    reason: 'missing payout'
  });
  assert.equal(payoutNotFound.status, 404);

  const invalidAmount = await agent.post('/payout-adjustments').send({
    payout_id: payoutIdA,
    adjustment_type: 'positive',
    adjustment_amount: '0.00',
    reason: 'zero amount should fail'
  });
  assert.equal(invalidAmount.status, 422);

  const failedAuditRows = await context.pool.query(
    `SELECT entity_id, details
     FROM audit_logs
     WHERE action = 'payout_adjustment_create_failed'
       AND organization_id = (
         SELECT organization_id
         FROM payout_batches
         WHERE id = $1
       )
     ORDER BY created_at ASC, id ASC`,
    [batchId]
  );

  const failedAudits = failedAuditRows.rows.map((row) => ({
    entity_id: row.entity_id,
    details: JSON.parse(row.details)
  }));
  assert.ok(
    failedAudits.some(
      (row) =>
        row.details.failure_reason === 'invalid_payload' &&
        row.details.failure_category === 'validation' &&
        row.details.request_metadata?.path === '/payout-adjustments'
    )
  );
  assert.ok(
    failedAudits.some(
      (row) =>
        row.details.failure_reason === 'payout_not_found' &&
        row.entity_id === 'pay_missing'
    )
  );
  assert.ok(
    failedAudits.some(
      (row) =>
        row.details.failure_reason === 'invalid_amount' &&
        row.entity_id === payoutIdA
    )
  );

  console.log('payout adjustment integration checks passed');
} finally {
  await context.close();
}
