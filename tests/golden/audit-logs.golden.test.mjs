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
  await createVerifiedUser(context, 'owner-audit-golden@example.com');
  const { agent } = await loginAgent(context, 'owner-audit-golden@example.com');
  const createdOrganization = await createOrganization(agent, 'Audit Golden Agency');
  const organizationId = createdOrganization.organization.id;

  await addOrganizationMember(context, {
    organizationId,
    email: 'admin-audit-golden@example.com',
    role: 'admin'
  });

  const ownerActor = await findOrganizationActorByEmail(
    context.pool,
    organizationId,
    'owner-audit-golden@example.com',
    'owner'
  );
  const adminActor = await findOrganizationActorByEmail(
    context.pool,
    organizationId,
    'admin-audit-golden@example.com',
    'admin'
  );

  await createAuditFixture(context.pool, {
    organizationId,
    ownerActor,
    adminActor
  });

  const list = await agent.get(
    '/audit-logs?start_date=2026-03-01&end_date=2026-03-03&sort_by=created_at&sort_direction=asc&page=2&page_size=2'
  );
  const detail = await agent.get('/audit-logs/aud_fixture_001');

  assert.equal(list.status, 200);
  assert.equal(detail.status, 200);

  const golden = {
    filters: list.body.filters,
    sorting: list.body.sorting,
    pagination: list.body.pagination,
    rows: list.body.audit_logs.map((row) => ({
      audit_log_id: row.audit_log_id,
      action: row.action,
      entity_type: row.entity_type,
      entity_id: row.entity_id
    })),
    detail: {
      audit_log_id: detail.body.audit_log.audit_log_id,
      action: detail.body.audit_log.action,
      entity_type: detail.body.audit_log.entity_type,
      before_state: detail.body.audit_log.before_state,
      after_state: detail.body.audit_log.after_state,
      metadata: detail.body.audit_log.metadata
    }
  };

  assert.deepEqual(golden, {
    filters: {
      action: null,
      entity_type: null,
      actor_user_id: null,
      actor_membership_id: null,
      start_date: '2026-03-01',
      end_date: '2026-03-03'
    },
    sorting: {
      sort_by: 'created_at',
      sort_direction: 'asc'
    },
    pagination: {
      page: 2,
      page_size: 2,
      total_rows: 3,
      total_pages: 2
    },
    rows: [
      {
        audit_log_id: 'aud_fixture_003',
        action: 'offer_assignment_update',
        entity_type: 'offer_assignment',
        entity_id: 'asg_fixture_001'
      }
    ],
    detail: {
      audit_log_id: 'aud_fixture_001',
      action: 'publisher_tier_settings_update',
      entity_type: 'organization_publisher_tier_settings',
      before_state: {
        tier_1: 40,
        tier_2: 55,
        tier_3: 70,
        tier_4: 80
      },
      after_state: {
        tier_1: 45,
        tier_2: 60,
        tier_3: 72,
        tier_4: 85
      },
      metadata: {
        payout_affecting_change: true
      }
    }
  });

  console.log('audit golden-data checks passed');
} finally {
  await context.close();
}
