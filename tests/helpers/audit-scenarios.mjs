import { randomUUID } from 'node:crypto';

export async function findOrganizationActorByEmail(pool, organizationId, email, role) {
  const result = await pool.query(
    `SELECT memberships.id AS membership_id, users.id AS user_id, users.email
     FROM memberships
     INNER JOIN users ON users.id = memberships.user_id
     WHERE memberships.organization_id = $1
       AND users.email = $2
     LIMIT 1`,
    [organizationId, email]
  );

  const row = result.rows[0];
  if (!row) {
    throw new Error(`Membership not found for ${email} in ${organizationId}`);
  }

  return {
    organizationId,
    sessionId: `sess-${row.membership_id}`,
    user: {
      id: row.user_id,
      email: row.email
    },
    membership: {
      id: row.membership_id,
      role,
      status: 'active'
    }
  };
}

export async function insertAuditLog(pool, log) {
  const auditLogId = log.id ?? `aud_${randomUUID().replace(/-/g, '')}`;

  await pool.query(
    `INSERT INTO audit_logs (
       id,
       organization_id,
       actor_user_id,
       actor_membership_id,
       action,
       entity_type,
       entity_id,
       details,
       created_at
     )
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
    [
      auditLogId,
      log.organizationId,
      log.actorUserId,
      log.actorMembershipId,
      log.action,
      log.entityType,
      log.entityId,
      typeof log.details === 'string' ? log.details : JSON.stringify(log.details),
      log.createdAt
    ]
  );

  return auditLogId;
}

export async function createAuditFixture(pool, params) {
  const createdIds = [];

  createdIds.push(
    await insertAuditLog(pool, {
      id: 'aud_fixture_001',
      organizationId: params.organizationId,
      actorUserId: params.ownerActor.user.id,
      actorMembershipId: params.ownerActor.membership.id,
      action: 'publisher_tier_settings_update',
      entityType: 'organization_publisher_tier_settings',
      entityId: params.organizationId,
      details: {
        before: {
          tier_1: 40,
          tier_2: 55,
          tier_3: 70,
          tier_4: 80
        },
        after: {
          tier_1: 45,
          tier_2: 60,
          tier_3: 72,
          tier_4: 85
        },
        metadata: {
          payout_affecting_change: true
        }
      },
      createdAt: new Date('2026-03-01T10:00:00.000Z')
    })
  );

  createdIds.push(
    await insertAuditLog(pool, {
      id: 'aud_fixture_002',
      organizationId: params.organizationId,
      actorUserId: params.adminActor.user.id,
      actorMembershipId: params.adminActor.membership.id,
      action: 'offer_update',
      entityType: 'offer',
      entityId: 'off_fixture_001',
      details: {
        before: {
          status: 'active',
          event_definitions: [{ event_code: 'sale', advertiser_payout: '10.00' }]
        },
        after: {
          status: 'active',
          event_definitions: [{ event_code: 'sale', advertiser_payout: '12.00' }]
        },
        metadata: {
          advertiser_event_payout_changed: true
        }
      },
      createdAt: new Date('2026-03-02T10:00:00.000Z')
    })
  );

  createdIds.push(
    await insertAuditLog(pool, {
      id: 'aud_fixture_003',
      organizationId: params.organizationId,
      actorUserId: params.ownerActor.user.id,
      actorMembershipId: params.ownerActor.membership.id,
      action: 'offer_assignment_update',
      entityType: 'offer_assignment',
      entityId: 'asg_fixture_001',
      details: {
        before: {
          postback_percent: 100,
          payout_overrides: [{ event_code: 'sale', publisher_payout_amount: '5.00' }]
        },
        after: {
          postback_percent: 90,
          payout_overrides: [{ event_code: 'sale', publisher_payout_amount: '6.00' }]
        },
        metadata: {
          custom_override_changed: true,
          payout_affecting_change: true
        }
      },
      createdAt: new Date('2026-03-03T10:00:00.000Z')
    })
  );

  return createdIds;
}
