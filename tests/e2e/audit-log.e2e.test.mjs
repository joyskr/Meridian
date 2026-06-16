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
  await createVerifiedUser(context, 'owner-audit-e2e@example.com');
  const { agent } = await loginAgent(context, 'owner-audit-e2e@example.com');
  const createdOrganization = await createOrganization(agent, 'Audit E2E Agency');
  const organizationId = createdOrganization.organization.id;

  await addOrganizationMember(context, {
    organizationId,
    email: 'admin-audit-e2e@example.com',
    role: 'admin'
  });

  const ownerActor = await findOrganizationActorByEmail(
    context.pool,
    organizationId,
    'owner-audit-e2e@example.com',
    'owner'
  );
  const adminActor = await findOrganizationActorByEmail(
    context.pool,
    organizationId,
    'admin-audit-e2e@example.com',
    'admin'
  );

  await createAuditFixture(context.pool, {
    organizationId,
    ownerActor,
    adminActor
  });

  const list = await agent.get(
    '/audit-logs?entity_type=offer&sort_by=created_at&sort_direction=desc&page=1&page_size=1'
  );
  assert.equal(list.status, 200);
  assert.deepEqual(list.body.filters, {
    action: null,
    entity_type: 'offer',
    actor_user_id: null,
    actor_membership_id: null,
    start_date: null,
    end_date: null
  });
  assert.deepEqual(list.body.sorting, {
    sort_by: 'created_at',
    sort_direction: 'desc'
  });
  assert.deepEqual(list.body.pagination, {
    page: 1,
    page_size: 1,
    total_rows: 1,
    total_pages: 1
  });
  assert.equal(list.body.audit_logs[0].audit_log_id, 'aud_fixture_002');

  const filtered = await agent.get(
    `/audit-logs?actor_membership_id=${ownerActor.membership.id}&start_date=2026-03-01&end_date=2026-03-03&sort_by=created_at&sort_direction=asc&page=1&page_size=25`
  );
  assert.equal(filtered.status, 200);
  assert.deepEqual(filtered.body.audit_logs.map((row) => row.audit_log_id), [
    'aud_fixture_001',
    'aud_fixture_003'
  ]);

  const detail = await agent.get('/audit-logs/aud_fixture_002');
  assert.equal(detail.status, 200);
  assert.equal(detail.body.audit_log.action, 'offer_update');
  assert.equal(detail.body.audit_log.entity_type, 'offer');
  assert.equal(detail.body.audit_log.entity_id, 'off_fixture_001');

  console.log('audit e2e checks passed');
} finally {
  await context.close();
}
