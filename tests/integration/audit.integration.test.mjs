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
  await createVerifiedUser(context, 'owner-audit-integration@example.com');
  const { agent } = await loginAgent(context, 'owner-audit-integration@example.com');
  const createdOrganization = await createOrganization(agent, 'Audit Integration Agency');
  const organizationId = createdOrganization.organization.id;

  await addOrganizationMember(context, {
    organizationId,
    email: 'admin-audit-integration@example.com',
    role: 'admin'
  });

  const ownerActor = await findOrganizationActorByEmail(
    context.pool,
    organizationId,
    'owner-audit-integration@example.com',
    'owner'
  );
  const adminActor = await findOrganizationActorByEmail(
    context.pool,
    organizationId,
    'admin-audit-integration@example.com',
    'admin'
  );

  await createAuditFixture(context.pool, {
    organizationId,
    ownerActor,
    adminActor
  });

  const list = await agent.get(
    '/audit-logs?start_date=2026-03-01&end_date=2026-03-03&sort_by=created_at&sort_direction=asc&page=1&page_size=2'
  );
  assert.equal(list.status, 200);
  assert.equal(list.body.audit_logs.length, 2);
  assert.deepEqual(list.body.pagination, {
    page: 1,
    page_size: 2,
    total_rows: 3,
    total_pages: 2
  });
  assert.equal(list.body.audit_logs[0].audit_log_id, 'aud_fixture_001');
  assert.equal(list.body.audit_logs[1].audit_log_id, 'aud_fixture_002');

  const filtered = await agent.get(
    '/audit-logs?action=offer_update&sort_by=created_at&sort_direction=desc&page=1&page_size=25'
  );
  assert.equal(filtered.status, 200);
  assert.equal(filtered.body.audit_logs.length, 1);
  assert.equal(filtered.body.audit_logs[0].audit_log_id, 'aud_fixture_002');

  const actorFiltered = await agent.get(
    `/audit-logs?actor_membership_id=${ownerActor.membership.id}&entity_type=offer_assignment&sort_by=created_at&sort_direction=desc&page=1&page_size=25`
  );
  assert.equal(actorFiltered.status, 200);
  assert.equal(actorFiltered.body.audit_logs.length, 1);
  assert.equal(actorFiltered.body.audit_logs[0].audit_log_id, 'aud_fixture_003');

  const dateFiltered = await agent.get(
    '/audit-logs?start_date=2026-03-02&end_date=2026-03-02&sort_by=created_at&sort_direction=asc&page=1&page_size=25'
  );
  assert.equal(dateFiltered.status, 200);
  assert.deepEqual(dateFiltered.body.audit_logs.map((row) => row.audit_log_id), ['aud_fixture_002']);

  const detail = await agent.get('/audit-logs/aud_fixture_003');
  assert.equal(detail.status, 200);
  assert.equal(detail.body.audit_log.action, 'offer_assignment_update');
  assert.deepEqual(detail.body.audit_log.before_state, {
    postback_percent: 100,
    payout_overrides: [{ event_code: 'sale', publisher_payout_amount: '5.00' }]
  });
  assert.deepEqual(detail.body.audit_log.after_state, {
    postback_percent: 90,
    payout_overrides: [{ event_code: 'sale', publisher_payout_amount: '6.00' }]
  });
  assert.deepEqual(detail.body.audit_log.metadata, {
    custom_override_changed: true,
    payout_affecting_change: true
  });

  console.log('audit integration checks passed');
} finally {
  await context.close();
}
