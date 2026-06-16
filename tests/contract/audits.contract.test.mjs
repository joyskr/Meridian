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
  await createVerifiedUser(context, 'owner-audit-contract@example.com');
  const { agent } = await loginAgent(context, 'owner-audit-contract@example.com');
  const createdOrganization = await createOrganization(agent, 'Audit Contract Agency');
  const organizationId = createdOrganization.organization.id;

  await addOrganizationMember(context, {
    organizationId,
    email: 'admin-audit-contract@example.com',
    role: 'admin'
  });

  const ownerActor = await findOrganizationActorByEmail(
    context.pool,
    organizationId,
    'owner-audit-contract@example.com',
    'owner'
  );
  const adminActor = await findOrganizationActorByEmail(
    context.pool,
    organizationId,
    'admin-audit-contract@example.com',
    'admin'
  );

  await createAuditFixture(context.pool, {
    organizationId,
    ownerActor,
    adminActor
  });

  const list = await agent.get(
    '/audit-logs?action=offer_update&sort_by=created_at&sort_direction=desc&page=1&page_size=25'
  );
  assert.equal(list.status, 200);
  assert.deepEqual(Object.keys(list.body).sort(), [
    'audit_logs',
    'filters',
    'pagination',
    'sorting'
  ]);
  assert.deepEqual(Object.keys(list.body.filters).sort(), [
    'action',
    'actor_membership_id',
    'actor_user_id',
    'end_date',
    'entity_type',
    'start_date'
  ]);
  assert.deepEqual(Object.keys(list.body.sorting).sort(), ['sort_by', 'sort_direction']);
  assert.deepEqual(Object.keys(list.body.pagination).sort(), [
    'page',
    'page_size',
    'total_pages',
    'total_rows'
  ]);
  assert.deepEqual(Object.keys(list.body.audit_logs[0]).sort(), [
    'action',
    'actor_membership_id',
    'actor_user_id',
    'after_state',
    'audit_log_id',
    'before_state',
    'created_at',
    'entity_id',
    'entity_type',
    'metadata',
    'organization_id'
  ]);

  const detail = await agent.get('/audit-logs/aud_fixture_001');
  assert.equal(detail.status, 200);
  assert.deepEqual(Object.keys(detail.body).sort(), ['audit_log']);
  assert.deepEqual(Object.keys(detail.body.audit_log).sort(), [
    'action',
    'actor_membership_id',
    'actor_user_id',
    'after_state',
    'audit_log_id',
    'before_state',
    'created_at',
    'entity_id',
    'entity_type',
    'metadata',
    'organization_id'
  ]);

  console.log('audit contract checks passed');
} finally {
  await context.close();
}
