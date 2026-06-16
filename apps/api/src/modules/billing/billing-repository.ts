import type { Database, Queryable } from '../../platform/database/database.js';
import type {
  BillingAuditLogRecord,
  PlanRecord,
  SubscriptionRecord,
  SubscriptionWithPlanRecord
} from './billing-types.js';

export class BillingRepository {
  constructor(private readonly database: Database) {}

  async withTransaction<Result>(callback: (repository: BillingRepository) => Promise<Result>) {
    return this.database.withTransaction((client) =>
      callback(new BillingRepository(transactionalDatabase(client)))
    );
  }

  async listPlans() {
    const result = await this.database.query<PlanRecord>(
      `SELECT id, code, name, description, status, created_at, updated_at
       FROM plans
       ORDER BY CASE status WHEN 'active' THEN 0 ELSE 1 END, created_at ASC, id ASC`
    );

    return result.rows;
  }

  async findPlanById(planId: string) {
    const result = await this.database.query<PlanRecord>(
      `SELECT id, code, name, description, status, created_at, updated_at
       FROM plans
       WHERE id = $1
       LIMIT 1`,
      [planId]
    );

    return result.rows[0] ?? null;
  }

  async findSubscriptionWithPlanByOrganizationId(organizationId: string) {
    const result = await this.database.query<SubscriptionWithPlanRecord>(
      `SELECT
         subscriptions.id AS subscription_id,
         subscriptions.organization_id AS subscription_organization_id,
         subscriptions.status AS subscription_status,
         subscriptions.trial_starts_at AS subscription_trial_starts_at,
         subscriptions.trial_ends_at AS subscription_trial_ends_at,
         subscriptions.current_period_starts_at AS subscription_current_period_starts_at,
         subscriptions.current_period_ends_at AS subscription_current_period_ends_at,
         subscriptions.suspended_at AS subscription_suspended_at,
         subscriptions.cancelled_at AS subscription_cancelled_at,
         subscriptions.expired_at AS subscription_expired_at,
         subscriptions.created_at AS subscription_created_at,
         subscriptions.updated_at AS subscription_updated_at,
         plans.id AS plan_id,
         plans.code AS plan_code,
         plans.name AS plan_name,
         plans.description AS plan_description,
         plans.status AS plan_status,
         plans.created_at AS plan_created_at,
         plans.updated_at AS plan_updated_at
       FROM subscriptions
       INNER JOIN plans ON plans.id = subscriptions.plan_id
       WHERE subscriptions.organization_id = $1
       LIMIT 1`,
      [organizationId]
    );

    return result.rows[0] ?? null;
  }

  async createSubscription(input: {
    id: string;
    organizationId: string;
    planId: string;
    status: SubscriptionRecord['status'];
    trialStartsAt: Date | null;
    trialEndsAt: Date | null;
    currentPeriodStartsAt: Date | null;
    currentPeriodEndsAt: Date | null;
    suspendedAt: Date | null;
    cancelledAt: Date | null;
    expiredAt: Date | null;
  }) {
    const result = await this.database.query<SubscriptionRecord>(
      `INSERT INTO subscriptions (
         id,
         organization_id,
         plan_id,
         status,
         trial_starts_at,
         trial_ends_at,
         current_period_starts_at,
         current_period_ends_at,
         suspended_at,
         cancelled_at,
         expired_at
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
       ON CONFLICT (organization_id) DO NOTHING
       RETURNING id, organization_id, plan_id, status, trial_starts_at, trial_ends_at, current_period_starts_at,
         current_period_ends_at, suspended_at, cancelled_at, expired_at, created_at, updated_at`,
      [
        input.id,
        input.organizationId,
        input.planId,
        input.status,
        input.trialStartsAt,
        input.trialEndsAt,
        input.currentPeriodStartsAt,
        input.currentPeriodEndsAt,
        input.suspendedAt,
        input.cancelledAt,
        input.expiredAt
      ]
    );

    return result.rows[0] ?? null;
  }

  async updateSubscription(input: {
    id: string;
    planId: string;
    status: SubscriptionRecord['status'];
    trialStartsAt: Date | null;
    trialEndsAt: Date | null;
    currentPeriodStartsAt: Date | null;
    currentPeriodEndsAt: Date | null;
    suspendedAt: Date | null;
    cancelledAt: Date | null;
    expiredAt: Date | null;
  }) {
    const result = await this.database.query<SubscriptionRecord>(
      `UPDATE subscriptions
       SET plan_id = $2,
           status = $3,
           trial_starts_at = $4,
           trial_ends_at = $5,
           current_period_starts_at = $6,
           current_period_ends_at = $7,
           suspended_at = $8,
           cancelled_at = $9,
           expired_at = $10,
           updated_at = NOW()
       WHERE id = $1
       RETURNING id, organization_id, plan_id, status, trial_starts_at, trial_ends_at, current_period_starts_at,
         current_period_ends_at, suspended_at, cancelled_at, expired_at, created_at, updated_at`,
      [
        input.id,
        input.planId,
        input.status,
        input.trialStartsAt,
        input.trialEndsAt,
        input.currentPeriodStartsAt,
        input.currentPeriodEndsAt,
        input.suspendedAt,
        input.cancelledAt,
        input.expiredAt
      ]
    );

    return result.rows[0] ?? null;
  }

  async createAuditLog(log: {
    id: string;
    organizationId: string;
    actorUserId: string;
    actorMembershipId: string;
    action: string;
    entityType: string;
    entityId: string;
    details: string;
  }) {
    const result = await this.database.query<BillingAuditLogRecord>(
      `INSERT INTO audit_logs (
         id,
         organization_id,
         actor_user_id,
         actor_membership_id,
         action,
         entity_type,
         entity_id,
         details
       )
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       RETURNING id, organization_id, actor_user_id, actor_membership_id, action, entity_type, entity_id, details, created_at`,
      [
        log.id,
        log.organizationId,
        log.actorUserId,
        log.actorMembershipId,
        log.action,
        log.entityType,
        log.entityId,
        log.details
      ]
    );

    return result.rows[0];
  }
}

function transactionalDatabase(client: Queryable): Database {
  return {
    query(queryText, values) {
      return client.query(queryText, values);
    },
    withTransaction() {
      throw new Error('Nested transactions are not supported in billing repository');
    },
    async close() {}
  };
}
