import assert from 'node:assert/strict';
import { createAuthTestContext } from '../helpers/auth-test-context.mjs';
import {
  addOrganizationMember,
  createOrganization,
  createVerifiedUser,
  loginAgent
} from '../helpers/membership-scenarios.mjs';
import { createFinalizedPayoutBatchFixture } from '../helpers/payout-scenarios.mjs';

const context = await createAuthTestContext();

try {
  await createVerifiedUser(context, 'owner-payout-adjustment-security@example.com');
  const { agent: ownerAgent } = await loginAgent(context, 'owner-payout-adjustment-security@example.com');
  const organization = await createOrganization(ownerAgent, 'Payout Adjustment Security Agency');

  await addOrganizationMember(context, {
    organizationId: organization.organization.id,
    email: 'manager-payout-adjustment-security@example.com',
    role: 'manager'
  });
  await addOrganizationMember(context, {
    organizationId: organization.organization.id,
    email: 'analyst-payout-adjustment-security@example.com',
    role: 'analyst'
  });
  await addOrganizationMember(context, {
    organizationId: organization.organization.id,
    email: 'viewer-payout-adjustment-security@example.com',
    role: 'viewer'
  });

  const fixture = await createFinalizedPayoutBatchFixture(context, ownerAgent, {
    advertiserName: 'Payout Adjustment Security Advertiser',
    publisherName: 'Payout Adjustment Security Publisher',
    offerName: 'Payout Adjustment Security Offer',
    trackingSlug: 'payout-adjustment-security-offer',
    redirectUrl: 'https://publisher.example/payout-adjustment-security',
    publisherTier: 'tier_4',
    tierSettings: {
      tier_1: 40,
      tier_2: 55,
      tier_3: 70,
      tier_4: 80
    }
  });

  await ownerAgent.post(`/payout-batches/${fixture.batch.id}/approve`);
  await ownerAgent.post(`/payout-batches/${fixture.batch.id}/export`);
  await ownerAgent.post(`/payout-batches/${fixture.batch.id}/reconcile`);

  const payoutId = fixture.batch.payouts[0].id;
  const createdAdjustment = await ownerAgent.post('/payout-adjustments').send({
    payout_id: payoutId,
    adjustment_type: 'positive',
    adjustment_amount: '1.00',
    reason: 'seed adjustment'
  });
  assert.equal(createdAdjustment.status, 201);

  const { agent: managerAgent } = await loginAgent(context, 'manager-payout-adjustment-security@example.com');
  await managerAgent.post('/organizations/select-active').send({
    organization_id: organization.organization.id
  });
  const managerRead = await managerAgent.get(`/payout-adjustments?payout_id=${payoutId}`);
  assert.equal(managerRead.status, 200);
  const managerCreate = await managerAgent.post('/payout-adjustments').send({
    payout_id: payoutId,
    adjustment_type: 'positive',
    adjustment_amount: '1.00',
    reason: 'manager should not create'
  });
  assert.equal(managerCreate.status, 403);
  assert.equal(managerCreate.body.error.code, 'payout_adjustment_forbidden');

  const managerAuditRows = await context.pool.query(
    `SELECT details
     FROM audit_logs
     WHERE action = 'payout_adjustment_create_failed'
       AND entity_type = 'payout_adjustment'
       AND entity_id = $1
     ORDER BY created_at DESC, id DESC
     LIMIT 1`,
    [payoutId]
  );
  const managerAuditDetails = JSON.parse(managerAuditRows.rows[0].details);
  assert.equal(managerAuditDetails.failure_category, 'authorization');
  assert.equal(managerAuditDetails.failure_reason, 'rbac_denied');
  assert.equal(managerAuditDetails.request_metadata.path, '/payout-adjustments');

  const { agent: analystAgent } = await loginAgent(context, 'analyst-payout-adjustment-security@example.com');
  await analystAgent.post('/organizations/select-active').send({
    organization_id: organization.organization.id
  });
  const analystRead = await analystAgent.get(`/payout-adjustments?payout_id=${payoutId}`);
  assert.equal(analystRead.status, 200);
  const analystCreate = await analystAgent.post('/payout-adjustments').send({
    payout_id: payoutId,
    adjustment_type: 'negative',
    adjustment_amount: '1.00',
    reason: 'analyst should not create'
  });
  assert.equal(analystCreate.status, 403);
  assert.equal(analystCreate.body.error.code, 'payout_adjustment_forbidden');

  const { agent: viewerAgent } = await loginAgent(context, 'viewer-payout-adjustment-security@example.com');
  await viewerAgent.post('/organizations/select-active').send({
    organization_id: organization.organization.id
  });
  const viewerRead = await viewerAgent.get(`/payout-adjustments?payout_id=${payoutId}`);
  assert.equal(viewerRead.status, 403);
  assert.equal(viewerRead.body.error.code, 'payout_read_forbidden');
  const viewerCreate = await viewerAgent.post('/payout-adjustments').send({
    payout_id: payoutId,
    adjustment_type: 'positive',
    adjustment_amount: '1.00',
    reason: 'viewer should not create'
  });
  assert.equal(viewerCreate.status, 403);
  assert.equal(viewerCreate.body.error.code, 'payout_adjustment_forbidden');

  await createVerifiedUser(context, 'owner-payout-adjustment-security-b@example.com');
  const { agent: otherOwnerAgent } = await loginAgent(context, 'owner-payout-adjustment-security-b@example.com');
  const organizationB = await createOrganization(otherOwnerAgent, 'Payout Adjustment Security Agency B');
  await otherOwnerAgent.post('/organizations/select-active').send({
    organization_id: organizationB.organization.id
  });

  const crossTenantRead = await otherOwnerAgent.get(
    `/payout-adjustments/${createdAdjustment.body.adjustment.id}`
  );
  assert.equal(crossTenantRead.status, 404);

  console.log('payout adjustment security checks passed');
} finally {
  await context.close();
}
