import assert from 'node:assert/strict';
import { AppError } from '../../apps/api/dist/platform/http/shared-error.js';
import { createAuthTestContext } from '../helpers/auth-test-context.mjs';
import { createOrganization, createVerifiedUser, loginAgent } from '../helpers/membership-scenarios.mjs';
import { createFinalizedPayoutBatchFixture } from '../helpers/payout-scenarios.mjs';

const context = await createAuthTestContext();

try {
  await createVerifiedUser(context, 'owner-payout-adjustment-unit@example.com');
  const { agent } = await loginAgent(context, 'owner-payout-adjustment-unit@example.com');
  const createdOrganization = await createOrganization(agent, 'Payout Adjustment Unit Agency');
  const organizationId = createdOrganization.organization.id;
  const ownerRow = await context.pool.query(
    `SELECT memberships.id AS membership_id, users.id AS user_id, users.email
     FROM memberships
     INNER JOIN users ON users.id = memberships.user_id
     WHERE memberships.organization_id = $1
       AND users.email = $2
     LIMIT 1`,
    [organizationId, 'owner-payout-adjustment-unit@example.com']
  );
  const ownerActor = {
    organizationId,
    sessionId: 'sess-owner',
    user: {
      id: ownerRow.rows[0].user_id,
      email: ownerRow.rows[0].email
    },
    membership: {
      id: ownerRow.rows[0].membership_id,
      role: 'owner',
      status: 'active'
    }
  };

  const fixture = await createFinalizedPayoutBatchFixture(context, agent, {
    advertiserName: 'Payout Adjustment Unit Advertiser',
    publisherName: 'Payout Adjustment Unit Publisher',
    offerName: 'Payout Adjustment Unit Offer',
    trackingSlug: 'payout-adjustment-unit-offer',
    redirectUrl: 'https://publisher.example/payout-adjustment-unit',
    publisherTier: 'tier_4',
    tierSettings: {
      tier_1: 40,
      tier_2: 55,
      tier_3: 70,
      tier_4: 80
    },
    payoutOverrides: []
  });

  await assert.rejects(
    () =>
      context.runtime.payoutService.createAdjustment(ownerActor, {
        payoutId: fixture.batch.payouts[0].id,
        adjustmentType: 'positive',
        adjustmentAmount: '2.00',
        reason: 'Draft batches must reject adjustments'
      }),
    (error) => {
      assert.ok(error instanceof AppError);
      assert.equal(error.code, 'payout_adjustment_draft_batch_forbidden');
      return true;
    }
  );

  const draftAdjustmentCount = await context.pool.query(
    `SELECT COUNT(*)::int AS count
     FROM payout_adjustments
     WHERE payout_id = $1`,
    [fixture.batch.payouts[0].id]
  );
  assert.equal(draftAdjustmentCount.rows[0].count, 0);

  await context.runtime.payoutService.deleteDraftBatch(ownerActor, fixture.batch.id);

  const deletedDraftBatch = await context.pool.query(
    `SELECT COUNT(*)::int AS count
     FROM payout_batches
     WHERE id = $1`,
    [fixture.batch.id]
  );
  assert.equal(deletedDraftBatch.rows[0].count, 0);

  const recreatedBatch = await context.runtime.payoutService.createBatch(ownerActor);
  const payoutId = recreatedBatch.batch.payouts[0].id;

  const approvedBatch = await context.runtime.payoutService.approveBatch(ownerActor, recreatedBatch.batch.id);
  assert.equal(approvedBatch.batch.status, 'approved');

  const approvedAdjustment = await context.runtime.payoutService.createAdjustment(ownerActor, {
    payoutId,
    adjustmentType: 'positive',
    adjustmentAmount: '1.00',
    reason: 'Manual increase after approval'
  });
  assert.equal(approvedAdjustment.adjustment.adjustment_type, 'positive');
  assert.equal(approvedAdjustment.adjustment.adjustment_amount, '1.00');
  assert.equal(approvedAdjustment.payout.original_publisher_payout, '8.00');
  assert.equal(approvedAdjustment.payout.effective_publisher_payout, '9.00');
  assert.equal(approvedAdjustment.payout.adjustments.length, 1);

  const exportedBatch = await context.runtime.payoutService.exportBatch(ownerActor, recreatedBatch.batch.id);
  assert.equal(exportedBatch.batch.status, 'exported');

  const exportedAdjustment = await context.runtime.payoutService.createAdjustment(ownerActor, {
    payoutId,
    adjustmentType: 'negative',
    adjustmentAmount: '0.50',
    reason: 'Manual decrease after export'
  });
  assert.equal(exportedAdjustment.adjustment.adjustment_type, 'negative');
  assert.equal(exportedAdjustment.payout.effective_publisher_payout, '8.50');
  assert.equal(exportedAdjustment.payout.adjustments.length, 2);

  const reconciledBatch = await context.runtime.payoutService.reconcileBatch(
    ownerActor,
    recreatedBatch.batch.id
  );
  assert.equal(reconciledBatch.batch.status, 'reconciled');

  const reconciledAdjustment = await context.runtime.payoutService.createAdjustment(ownerActor, {
    payoutId,
    adjustmentType: 'positive',
    adjustmentAmount: '0.25',
    reason: 'Manual increase after reconciliation'
  });
  assert.equal(reconciledAdjustment.adjustment.adjustment_type, 'positive');
  assert.equal(reconciledAdjustment.payout.effective_publisher_payout, '8.75');
  assert.equal(reconciledAdjustment.payout.adjustments.length, 3);

  const payoutRow = await context.pool.query(
    `SELECT publisher_payout::text AS publisher_payout
     FROM payouts
     WHERE id = $1`,
    [payoutId]
  );
  assert.equal(Number.parseFloat(payoutRow.rows[0].publisher_payout).toFixed(2), '8.00');

  await assert.rejects(
    () => context.runtime.conversionService.reprocessConversion(ownerActor, fixture.conversions[0].id),
    (error) => {
      assert.ok(error instanceof AppError);
      assert.equal(error.code, 'conversion_reprocess_blocked_by_payout');
      return true;
    }
  );

  console.log('payout adjustment service checks passed');
} finally {
  await context.close();
}
