import assert from 'node:assert/strict';
import { AppError } from '../../apps/api/dist/platform/http/shared-error.js';
import { createDatabase } from '../../apps/api/dist/platform/database/database.js';
import { AuditRepository } from '../../apps/api/dist/modules/audits/audit-repository.js';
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
  await createVerifiedUser(context, 'owner-audit-unit@example.com');
  const { agent } = await loginAgent(context, 'owner-audit-unit@example.com');
  const createdOrganization = await createOrganization(agent, 'Audit Unit Agency');
  const organizationId = createdOrganization.organization.id;

  await addOrganizationMember(context, {
    organizationId,
    email: 'admin-audit-unit@example.com',
    role: 'admin'
  });
  await addOrganizationMember(context, {
    organizationId,
    email: 'viewer-audit-unit@example.com',
    role: 'viewer'
  });

  const ownerActor = await findOrganizationActorByEmail(
    context.pool,
    organizationId,
    'owner-audit-unit@example.com',
    'owner'
  );
  const adminActor = await findOrganizationActorByEmail(
    context.pool,
    organizationId,
    'admin-audit-unit@example.com',
    'admin'
  );
  const viewerActor = await findOrganizationActorByEmail(
    context.pool,
    organizationId,
    'viewer-audit-unit@example.com',
    'viewer'
  );

  await createAuditFixture(context.pool, {
    organizationId,
    ownerActor,
    adminActor
  });

  const repository = new AuditRepository(createDatabase(context.pool));

  const filtered = await repository.listAuditLogs(organizationId, {
    action: 'offer_update',
    entityType: null,
    actorUserId: null,
    actorMembershipId: null,
    createdAtGte: new Date('2026-03-01T00:00:00.000Z'),
    createdAtLt: new Date('2026-03-04T00:00:00.000Z'),
    sortBy: 'created_at',
    sortDirection: 'desc',
    page: 1,
    pageSize: 25
  });
  assert.equal(filtered.totalRows, 1);
  assert.equal(filtered.auditLogs[0].id, 'aud_fixture_002');

  const paginated = await repository.listAuditLogs(organizationId, {
    action: null,
    entityType: null,
    actorUserId: null,
    actorMembershipId: null,
    createdAtGte: new Date('2026-03-01T00:00:00.000Z'),
    createdAtLt: new Date('2026-03-04T00:00:00.000Z'),
    sortBy: 'created_at',
    sortDirection: 'asc',
    page: 2,
    pageSize: 1
  });
  assert.equal(paginated.totalRows, 3);
  assert.deepEqual(paginated.auditLogs.map((row) => row.id), ['aud_fixture_002']);

  const list = await context.runtime.auditService.listAuditLogs(ownerActor, {
    start_date: '2026-03-01',
    end_date: '2026-03-03',
    sort_by: 'created_at',
    sort_direction: 'asc',
    page: 1,
    page_size: 25
  });
  assert.equal(list.audit_logs.length, 3);
  assert.deepEqual(list.audit_logs[0].before_state, {
    tier_1: 40,
    tier_2: 55,
    tier_3: 70,
    tier_4: 80
  });
  assert.deepEqual(list.audit_logs[0].after_state, {
    tier_1: 45,
    tier_2: 60,
    tier_3: 72,
    tier_4: 85
  });
  assert.deepEqual(list.audit_logs[0].metadata, {
    payout_affecting_change: true
  });

  const detail = await context.runtime.auditService.getAuditLog(adminActor, 'aud_fixture_003');
  assert.equal(detail.audit_log.action, 'offer_assignment_update');
  assert.equal(detail.audit_log.entity_id, 'asg_fixture_001');
  assert.deepEqual(detail.audit_log.metadata, {
    custom_override_changed: true,
    payout_affecting_change: true
  });

  await assert.rejects(
    () =>
      context.runtime.auditService.listAuditLogs(viewerActor, {
        sort_by: 'created_at',
        sort_direction: 'desc',
        page: 1,
        page_size: 25
      }),
    (error) => {
      assert.ok(error instanceof AppError);
      assert.equal(error.code, 'audit_log_read_forbidden');
      return true;
    }
  );

  console.log('audit repository unit checks passed');
} finally {
  await context.close();
}
