import { AppError } from '../../platform/http/shared-error.js';
import type { RuntimeConfig } from '../../platform/config/env.js';
import { createPublicId } from '../../platform/security/ids.js';
import type { OrganizationActor } from '../memberships/membership-types.js';
import { BillingEntitlementService } from './billing-entitlement-service.js';
import { BillingRepository } from './billing-repository.js';
import { BillingUsageService } from './billing-usage-service.js';
import type {
  PlanRecord,
  SubscriptionStatus,
  SubscriptionWithPlanRecord
} from './billing-types.js';

type UpdateSubscriptionInput = {
  planId?: string;
  status?: SubscriptionStatus;
  trialStartsAt?: string | null;
  trialEndsAt?: string | null;
  currentPeriodStartsAt?: string | null;
  currentPeriodEndsAt?: string | null;
  suspendedAt?: string | null;
  cancelledAt?: string | null;
  expiredAt?: string | null;
};

export class BillingService {
  private readonly entitlementService: BillingEntitlementService;
  private readonly usageService: BillingUsageService;

  constructor(
    private readonly repository: BillingRepository,
    private readonly config: RuntimeConfig
  ) {
    this.entitlementService = new BillingEntitlementService(repository);
    this.usageService = new BillingUsageService(this.entitlementService);
  }

  async getSubscription(actor: OrganizationActor) {
    ensureBillingReadAllowed(actor);
    const subscription = await this.repository.findSubscriptionWithPlanByOrganizationId(
      actor.organizationId
    );

    return {
      subscription: subscription ? presentSubscription(subscription) : null
    };
  }

  async listPlans(actor: OrganizationActor) {
    ensureBillingReadAllowed(actor);
    const plans = await this.repository.listPlans();

    return {
      plans: plans.map(presentPlan)
    };
  }

  async getEntitlements(actor: OrganizationActor) {
    return this.entitlementService.getEntitlements(actor);
  }

  async getUsage(actor: OrganizationActor) {
    return this.usageService.getUsage(actor);
  }

  async requireOrganizationWriteAccess(actor: Pick<OrganizationActor, 'organizationId'>) {
    return this.entitlementService.requireOrganizationWriteAccess(actor);
  }

  async requireOrganizationFeatureAccess(actor: OrganizationActor, feature: string) {
    return this.entitlementService.requireOrganizationFeatureAccess(actor, feature);
  }

  async updateSubscription(actor: OrganizationActor, input: UpdateSubscriptionInput) {
    ensurePlatformAdminMutationAllowed(actor, this.config);

    const result = await this.repository.withTransaction(async (repository) => {
      const current = await repository.findSubscriptionWithPlanByOrganizationId(
        actor.organizationId
      );

      if (!current) {
        throw new AppError(
          'billing_subscription_not_found',
          'not_found',
          'Subscription could not be resolved for this organization',
          404
        );
      }

      const nextPlan = await resolveNextPlan(repository, current, input.planId);
      const nextState = resolveNextState(current, input, nextPlan.id);

      validateStatusTransition(current.subscription_status, nextState.status);
      validateTrialWindow(nextState);
      validateCurrentPeriod(nextState);

      const updated = await repository.updateSubscription({
        id: current.subscription_id,
        planId: nextPlan.id,
        status: nextState.status,
        trialStartsAt: nextState.trialStartsAt,
        trialEndsAt: nextState.trialEndsAt,
        currentPeriodStartsAt: nextState.currentPeriodStartsAt,
        currentPeriodEndsAt: nextState.currentPeriodEndsAt,
        suspendedAt: nextState.suspendedAt,
        cancelledAt: nextState.cancelledAt,
        expiredAt: nextState.expiredAt
      });

      if (!updated) {
        throw new AppError(
          'billing_subscription_not_found',
          'not_found',
          'Subscription could not be updated',
          404
        );
      }

      const refreshed = await repository.findSubscriptionWithPlanByOrganizationId(actor.organizationId);

      if (!refreshed) {
        throw new AppError(
          'billing_subscription_not_found',
          'not_found',
          'Updated subscription could not be resolved',
          404
        );
      }

      await writeSubscriptionAuditLogs(repository, actor, current, refreshed);

      return refreshed;
    });

    return {
      subscription: presentSubscription(result)
    };
  }
}

async function resolveNextPlan(
  repository: BillingRepository,
  current: SubscriptionWithPlanRecord,
  nextPlanId: string | undefined
) {
  if (!nextPlanId) {
    return presentPlanRecord(current);
  }

  const plan = await repository.findPlanById(nextPlanId);

  if (!plan) {
    throw new AppError('billing_plan_not_found', 'not_found', 'Plan was not found', 404);
  }

  if (plan.status !== 'active' && plan.id !== current.plan_id) {
    throw new AppError(
      'billing_plan_assignment_forbidden',
      'business_rule',
      'Archived plans cannot be newly assigned',
      422
    );
  }

  return plan;
}

function resolveNextState(
  current: SubscriptionWithPlanRecord,
  input: UpdateSubscriptionInput,
  nextPlanId: string
) {
  const nextStatus = input.status ?? current.subscription_status;
  const trialStartsAt = parsePatchedDate(input.trialStartsAt, current.subscription_trial_starts_at);
  const trialEndsAt = parsePatchedDate(input.trialEndsAt, current.subscription_trial_ends_at);
  const currentPeriodStartsAt = parsePatchedDate(
    input.currentPeriodStartsAt,
    current.subscription_current_period_starts_at
  );
  const currentPeriodEndsAt = parsePatchedDate(
    input.currentPeriodEndsAt,
    current.subscription_current_period_ends_at
  );
  const now = new Date();

  return {
    planId: nextPlanId,
    status: nextStatus,
    trialStartsAt,
    trialEndsAt,
    currentPeriodStartsAt,
    currentPeriodEndsAt,
    suspendedAt:
      nextStatus === 'suspended'
        ? parseStateTimestamp(input.suspendedAt, current.subscription_suspended_at, now)
        : null,
    cancelledAt:
      nextStatus === 'cancelled'
        ? parseStateTimestamp(input.cancelledAt, current.subscription_cancelled_at, now)
        : null,
    expiredAt:
      nextStatus === 'expired'
        ? parseStateTimestamp(input.expiredAt, current.subscription_expired_at, now)
        : null
  };
}

function parsePatchedDate(nextValue: string | null | undefined, currentValue: Date | null) {
  if (nextValue === undefined) {
    return currentValue;
  }

  if (nextValue === null) {
    return null;
  }

  return parseTimestamp(nextValue);
}

function parseStateTimestamp(nextValue: string | null | undefined, currentValue: Date | null, now: Date) {
  if (nextValue === undefined) {
    return currentValue ?? now;
  }

  if (nextValue === null) {
    return now;
  }

  return parseTimestamp(nextValue);
}

function parseTimestamp(value: string) {
  const parsed = new Date(value);

  if (Number.isNaN(parsed.getTime())) {
    throw new AppError(
      'billing_timestamp_invalid',
      'validation',
      'Timestamp must be a valid ISO value',
      400
    );
  }

  return parsed;
}

function validateStatusTransition(currentStatus: SubscriptionStatus, nextStatus: SubscriptionStatus) {
  if (currentStatus === nextStatus) {
    return;
  }

  const allowed = ALLOWED_SUBSCRIPTION_TRANSITIONS[currentStatus];

  if (!allowed.includes(nextStatus)) {
    throw new AppError(
      'billing_subscription_transition_forbidden',
      'business_rule',
      'Subscription status transition is not allowed',
      422
    );
  }
}

function validateTrialWindow(nextState: {
  status: SubscriptionStatus;
  trialStartsAt: Date | null;
  trialEndsAt: Date | null;
}) {
  if (
    nextState.trialStartsAt &&
    nextState.trialEndsAt &&
    nextState.trialStartsAt.getTime() > nextState.trialEndsAt.getTime()
  ) {
    throw new AppError(
      'billing_trial_window_invalid',
      'validation',
      'Trial start must be less than or equal to trial end',
      400
    );
  }

  if (
    nextState.status === 'trialing' &&
    (!nextState.trialStartsAt || !nextState.trialEndsAt)
  ) {
    throw new AppError(
      'billing_trial_window_required',
      'business_rule',
      'Trialing subscriptions require a start and end timestamp',
      422
    );
  }
}

function validateCurrentPeriod(nextState: {
  currentPeriodStartsAt: Date | null;
  currentPeriodEndsAt: Date | null;
}) {
  if (
    nextState.currentPeriodStartsAt &&
    nextState.currentPeriodEndsAt &&
    nextState.currentPeriodStartsAt.getTime() > nextState.currentPeriodEndsAt.getTime()
  ) {
    throw new AppError(
      'billing_current_period_invalid',
      'validation',
      'Current period start must be less than or equal to current period end',
      400
    );
  }
}

async function writeSubscriptionAuditLogs(
  repository: BillingRepository,
  actor: OrganizationActor,
  previous: SubscriptionWithPlanRecord,
  next: SubscriptionWithPlanRecord
) {
  const auditWrites: Array<Promise<unknown>> = [];

  if (previous.plan_id !== next.plan_id) {
    auditWrites.push(
      repository.createAuditLog({
        id: createPublicId('aud'),
        organizationId: actor.organizationId,
        actorUserId: actor.user.id,
        actorMembershipId: actor.membership.id,
        action: 'billing_plan_assignment_changed',
        entityType: 'subscription',
        entityId: next.subscription_id,
        details: JSON.stringify({
          before: {
            plan_id: previous.plan_id,
            plan_code: previous.plan_code
          },
          after: {
            plan_id: next.plan_id,
            plan_code: next.plan_code
          }
        })
      })
    );
  }

  if (previous.subscription_status !== next.subscription_status) {
    auditWrites.push(
      repository.createAuditLog({
        id: createPublicId('aud'),
        organizationId: actor.organizationId,
        actorUserId: actor.user.id,
        actorMembershipId: actor.membership.id,
        action: resolveStatusAuditAction(
          previous.subscription_status,
          next.subscription_status
        ),
        entityType: 'subscription',
        entityId: next.subscription_id,
        details: JSON.stringify({
          before: {
            status: previous.subscription_status
          },
          after: {
            status: next.subscription_status
          }
        })
      })
    );
  }

  if (
    timestampValue(previous.subscription_trial_starts_at) !== timestampValue(next.subscription_trial_starts_at) ||
    timestampValue(previous.subscription_trial_ends_at) !== timestampValue(next.subscription_trial_ends_at)
  ) {
    auditWrites.push(
      repository.createAuditLog({
        id: createPublicId('aud'),
        organizationId: actor.organizationId,
        actorUserId: actor.user.id,
        actorMembershipId: actor.membership.id,
        action: 'billing_trial_window_changed',
        entityType: 'subscription',
        entityId: next.subscription_id,
        details: JSON.stringify({
          before: {
            trial_starts_at: timestampValue(previous.subscription_trial_starts_at),
            trial_ends_at: timestampValue(previous.subscription_trial_ends_at)
          },
          after: {
            trial_starts_at: timestampValue(next.subscription_trial_starts_at),
            trial_ends_at: timestampValue(next.subscription_trial_ends_at)
          }
        })
      })
    );
  }

  await Promise.all(auditWrites);
}

function resolveStatusAuditAction(
  previousStatus: SubscriptionStatus | null,
  nextStatus: SubscriptionStatus
) {
  if (nextStatus === 'suspended') {
    return 'billing_subscription_suspended';
  }

  if (nextStatus === 'cancelled') {
    return 'billing_subscription_cancelled';
  }

  if (nextStatus === 'expired') {
    return 'billing_subscription_expired';
  }

  if (nextStatus === 'active' && (previousStatus === 'suspended' || previousStatus === 'cancelled')) {
    return 'billing_subscription_reactivated';
  }

  if (nextStatus === 'active') {
    return 'billing_subscription_activated';
  }

  if (nextStatus === 'trialing') {
    return 'billing_subscription_trialing';
  }

  return 'billing_subscription_status_changed';
}

function ensureBillingReadAllowed(actor: OrganizationActor) {
  if (actor.membership.role === 'owner' || actor.membership.role === 'admin') {
    return;
  }

  throw new AppError(
    'billing_read_forbidden',
    'authorization',
    'Current membership cannot read billing state',
    403
  );
}

function ensurePlatformAdminMutationAllowed(
  actor: OrganizationActor,
  config: RuntimeConfig
) {
  if (config.platformAdminEmails.includes(actor.user.email.toLowerCase())) {
    return;
  }

  throw new AppError(
    'billing_mutation_forbidden',
    'authorization',
    'Billing mutations are restricted to platform administrators',
    403
  );
}

function presentSubscription(subscription: SubscriptionWithPlanRecord) {
  return {
    id: subscription.subscription_id,
    organization_id: subscription.subscription_organization_id,
    plan: presentPlanSummary(subscription),
    status: subscription.subscription_status,
    trial_starts_at: timestampValue(subscription.subscription_trial_starts_at),
    trial_ends_at: timestampValue(subscription.subscription_trial_ends_at),
    current_period_starts_at: timestampValue(subscription.subscription_current_period_starts_at),
    current_period_ends_at: timestampValue(subscription.subscription_current_period_ends_at),
    suspended_at: timestampValue(subscription.subscription_suspended_at),
    cancelled_at: timestampValue(subscription.subscription_cancelled_at),
    expired_at: timestampValue(subscription.subscription_expired_at),
    created_at: subscription.subscription_created_at.toISOString(),
    updated_at: subscription.subscription_updated_at.toISOString()
  };
}

function presentPlan(plan: PlanRecord) {
  return {
    id: plan.id,
    code: plan.code,
    name: plan.name,
    description: plan.description,
    status: plan.status,
    created_at: plan.created_at.toISOString(),
    updated_at: plan.updated_at.toISOString()
  };
}

function presentPlanSummary(subscription: SubscriptionWithPlanRecord) {
  return {
    id: subscription.plan_id,
    code: subscription.plan_code,
    name: subscription.plan_name,
    description: subscription.plan_description,
    status: subscription.plan_status
  };
}

function presentPlanRecord(subscription: SubscriptionWithPlanRecord): PlanRecord {
  return {
    id: subscription.plan_id,
    code: subscription.plan_code,
    name: subscription.plan_name,
    description: subscription.plan_description,
    status: subscription.plan_status,
    created_at: subscription.plan_created_at,
    updated_at: subscription.plan_updated_at
  };
}

function timestampValue(value: Date | null) {
  return value ? value.toISOString() : null;
}

const ALLOWED_SUBSCRIPTION_TRANSITIONS: Record<SubscriptionStatus, SubscriptionStatus[]> = {
  trialing: ['active', 'suspended', 'expired'],
  active: ['suspended', 'cancelled', 'expired'],
  suspended: ['active', 'cancelled', 'expired'],
  cancelled: ['active', 'suspended', 'expired'],
  expired: []
};
