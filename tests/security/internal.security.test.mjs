import assert from 'node:assert/strict';
import request from 'supertest';
import { createAuthTestContext } from '../helpers/auth-test-context.mjs';
import {
  addOrganizationMember,
  loginAgent
} from '../helpers/membership-scenarios.mjs';
import { createInternalFixture } from '../helpers/internal-scenarios.mjs';

const context = await createAuthTestContext({
  PLATFORM_ADMIN_EMAILS: 'platform-admin-internal@example.com'
});

try {
  const fixture = await createInternalFixture(context);

  await addOrganizationMember(context, {
    organizationId: fixture.organizationA.id,
    email: 'internal-admin-a@example.com',
    role: 'admin'
  });
  await addOrganizationMember(context, {
    organizationId: fixture.organizationA.id,
    email: 'internal-analyst-a@example.com',
    role: 'analyst'
  });
  await addOrganizationMember(context, {
    organizationId: fixture.organizationA.id,
    email: 'internal-viewer-a@example.com',
    role: 'viewer'
  });

  const adminAgent = (await loginAgent(context, 'internal-admin-a@example.com')).agent;
  const managerAgent = (await loginAgent(context, 'internal-manager-a@example.com')).agent;
  const analystAgent = (await loginAgent(context, 'internal-analyst-a@example.com')).agent;
  const viewerAgent = (await loginAgent(context, 'internal-viewer-a@example.com')).agent;

  const platformRead = await fixture.platformAdminAgent.get(
    `/internal/organizations/${fixture.organizationB.id}`
  );
  assert.equal(platformRead.status, 200);

  for (const deniedResponse of [
    await fixture.ownerAgentA.get('/internal/organizations'),
    await adminAgent.get('/internal/organizations'),
    await managerAgent.get('/internal/organizations'),
    await analystAgent.get('/internal/organizations'),
    await viewerAgent.get('/internal/organizations')
  ]) {
    assert.equal(deniedResponse.status, 403);
    assert.equal(deniedResponse.body.error.code, 'internal_operations_forbidden');
  }

  const unauthenticated = await request(context.app).get('/internal/organizations');
  assert.equal(unauthenticated.status, 401);

  const tenantAuditScreen = await fixture.ownerAgentA.get(
    '/audit-logs?sort_by=created_at&sort_direction=desc&page=1&page_size=25'
  );
  assert.equal(tenantAuditScreen.status, 200);
  assert.ok(
    tenantAuditScreen.body.audit_logs.every((row) => !String(row.audit_log_id).startsWith('pia_'))
  );

  const deniedAuditRows = await context.pool.query(
    `SELECT outcome, target_entity_type, target_entity_id
     FROM internal_audit_logs
     WHERE outcome = 'denied_access'
     ORDER BY created_at ASC, id ASC`,
    []
  );
  assert.ok(deniedAuditRows.rows.length >= 6);
  assert.ok(
    deniedAuditRows.rows.every(
      (row) => row.target_entity_type === 'organization' && row.target_entity_id === '*'
    )
  );

  console.log('internal security checks passed');
} finally {
  await context.close();
}
