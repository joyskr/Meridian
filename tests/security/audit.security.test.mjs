import assert from 'node:assert/strict';
import { createAuthTestContext } from '../helpers/auth-test-context.mjs';
import { createAuditFixture, findOrganizationActorByEmail } from '../helpers/audit-scenarios.mjs';
import {
  addOrganizationMember,
  createOrganization,
  createVerifiedUser,
  loginAgent
} from '../helpers/membership-scenarios.mjs';

const context = await createAuthTestContext();

try {
  await createVerifiedUser(context, 'owner-audit-security@example.com');
  const { agent: ownerAgent } = await loginAgent(context, 'owner-audit-security@example.com');
  const createdOrganization = await createOrganization(ownerAgent, 'Audit Security Agency');
  const organizationId = createdOrganization.organization.id;

  await addOrganizationMember(context, {
    organizationId,
    email: 'admin-audit-security@example.com',
    role: 'admin'
  });
  await addOrganizationMember(context, {
    organizationId,
    email: 'manager-audit-security@example.com',
    role: 'manager'
  });
  await addOrganizationMember(context, {
    organizationId,
    email: 'analyst-audit-security@example.com',
    role: 'analyst'
  });
  await addOrganizationMember(context, {
    organizationId,
    email: 'viewer-audit-security@example.com',
    role: 'viewer'
  });

  const ownerActor = await findOrganizationActorByEmail(
    context.pool,
    organizationId,
    'owner-audit-security@example.com',
    'owner'
  );
  const adminActor = await findOrganizationActorByEmail(
    context.pool,
    organizationId,
    'admin-audit-security@example.com',
    'admin'
  );

  await createAuditFixture(context.pool, {
    organizationId,
    ownerActor,
    adminActor
  });

  const { agent: adminAgent } = await loginAgent(context, 'admin-audit-security@example.com');
  await adminAgent.post('/organizations/select-active').send({
    organization_id: organizationId
  });
  const adminRead = await adminAgent.get('/audit-logs?sort_by=created_at&sort_direction=desc&page=1&page_size=25');
  assert.equal(adminRead.status, 200);

  const { agent: managerAgent } = await loginAgent(context, 'manager-audit-security@example.com');
  await managerAgent.post('/organizations/select-active').send({
    organization_id: organizationId
  });
  const managerRead = await managerAgent.get('/audit-logs?sort_by=created_at&sort_direction=desc&page=1&page_size=25');
  assert.equal(managerRead.status, 403);
  assert.equal(managerRead.body.error.code, 'audit_log_read_forbidden');

  const { agent: analystAgent } = await loginAgent(context, 'analyst-audit-security@example.com');
  await analystAgent.post('/organizations/select-active').send({
    organization_id: organizationId
  });
  const analystRead = await analystAgent.get('/audit-logs?sort_by=created_at&sort_direction=desc&page=1&page_size=25');
  assert.equal(analystRead.status, 403);
  assert.equal(analystRead.body.error.code, 'audit_log_read_forbidden');

  const { agent: viewerAgent } = await loginAgent(context, 'viewer-audit-security@example.com');
  await viewerAgent.post('/organizations/select-active').send({
    organization_id: organizationId
  });
  const viewerRead = await viewerAgent.get('/audit-logs?sort_by=created_at&sort_direction=desc&page=1&page_size=25');
  assert.equal(viewerRead.status, 403);
  assert.equal(viewerRead.body.error.code, 'audit_log_read_forbidden');

  await createVerifiedUser(context, 'owner-audit-security-b@example.com');
  const { agent: otherOwnerAgent } = await loginAgent(context, 'owner-audit-security-b@example.com');
  const otherOrganization = await createOrganization(otherOwnerAgent, 'Audit Security Agency B');
  await otherOwnerAgent.post('/organizations/select-active').send({
    organization_id: otherOrganization.organization.id
  });

  const crossTenantList = await otherOwnerAgent.get(
    '/audit-logs?start_date=2026-03-01&end_date=2026-03-03&sort_by=created_at&sort_direction=desc&page=1&page_size=25'
  );
  assert.equal(crossTenantList.status, 200);
  assert.deepEqual(crossTenantList.body.audit_logs, []);

  const crossTenantDetail = await otherOwnerAgent.get('/audit-logs/aud_fixture_001');
  assert.equal(crossTenantDetail.status, 404);
  assert.equal(crossTenantDetail.body.error.code, 'audit_log_not_found');

  console.log('audit security checks passed');
} finally {
  await context.close();
}
