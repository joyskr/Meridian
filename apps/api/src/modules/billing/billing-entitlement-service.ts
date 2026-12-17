import { AppError } from '../../platform/http/shared-error.js';
import type { OrganizationActor } from '../memberships/membership-types.js';
import { BillingRepository } from './billing-repository.js';
import type { SubscriptionStatus, SubscriptionWithPlanRecord } from './billing-types.js';

export type BillingBlockingReason =
  | 'no_subscription'
  | 'trial_ended'
  | 'suspended'
  | 'cancelled'
  | 'expired'
  | null;

export type EvaluatedBillingEntitlement = {
  organization_id: string;
  subscription_id: string | null;
  plan: {
    id: string;
    code: string;
    name: string;
    description: string | null;
    status: 'active' | 'archived';
  } | null;
  subscription_status: SubscriptionStatus | null;
  access_active: boolean;
  blocking_reason: BillingBlockingReason;
  derived_at: string;
  features: string[];
};

export class BillingEntitlementService {
  constructor(private readonly repository: BillingRepository) {}

  async getEntitlements(actor: OrganizationActor, now = new Date()) {
    ensureBillingReadAllowed(actor);

    return {
      entitlements: await this.evaluateOrganizationEntitlements(actor.organizationId, now)
    };
  }

  async evaluateOrganizationEntitlements(organizationId: string, now = new Date()) {
    const subscription = await this.repository.findSubscriptionWithPlanByOrganizationId(organizationId);

    if (!subscription) {
      return {
        organization_id: organizationId,
        subscription_id: null,
        plan: null,
        subscription_status: null,
        access_active: false,
        blocking_reason: 'no_subscription',
        derived_at: now.toISOString(),
        features: [] as string[]
      } satisfies EvaluatedBillingEntitlement;
    }

    const { accessActive, blockingReason } = evaluateAccessState(subscription, now);

    return {
      organization_id: organizationId,
      subscription_id: subscription.subscription_id,
      plan: {
        id: subscription.plan_id,
        code: subscription.plan_code,
        name: subscription.plan_name,
        description: subscription.plan_description,
        status: subscription.plan_status
      },
      subscription_status: subscription.subscription_status,
      access_active: accessActive,
      blocking_reason: blockingReason,
      derived_at: now.toISOString(),
      features: [] as string[]
    } satisfies EvaluatedBillingEntitlement;
  }

  async requireOrganizationWriteAccess(actor: Pick<OrganizationActor, 'organizationId'>, now = new Date()) {
    const entitlements = await this.evaluateOrganizationEntitlements(actor.organizationId, now);

    if (entitlements.access_active) {
      return entitlements;
    }

    throw createEntitlementDeniedError(entitlements);
  }

  async requireOrganizationFeatureAccess(
    actor: OrganizationActor,
    feature: string,
    now = new Date()
  ) {
    const entitlements = await this.requireOrganizationWriteAccess(actor, now);

    if (entitlements.features.includes(feature)) {
      return entitlements;
    }

    throw new AppError(
      'billing_feature_not_entitled',
      'authorization',
      'Current subscription is not entitled to this feature',
      403,
      {
        subscription_status: entitlements.subscription_status,
        blocking_reason: entitlements.blocking_reason,
        required_feature: feature
      }
    );
  }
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

function evaluateAccessState(subscription: SubscriptionWithPlanRecord, now: Date) {
  if (subscription.subscription_status === 'suspended') {
    return {
      accessActive: false,
      blockingReason: 'suspended' as const
    };
  }

  if (subscription.subscription_status === 'expired') {
    return {
      accessActive: false,
      blockingReason: 'expired' as const
    };
  }

  if (subscription.subscription_status === 'trialing') {
    const active =
      subscription.subscription_trial_ends_at != null &&
      subscription.subscription_trial_ends_at.getTime() >= now.getTime();

    return {
      accessActive: active,
      blockingReason: active ? null : ('trial_ended' as const)
    };
  }

  if (subscription.subscription_status === 'cancelled') {
    const active =
      subscription.subscription_current_period_ends_at != null &&
      subscription.subscription_current_period_ends_at.getTime() >= now.getTime();

    return {
      accessActive: active,
      blockingReason: active ? null : ('cancelled' as const)
    };
  }

  return {
    accessActive: true,
    blockingReason: null
  };
}

function createEntitlementDeniedError(entitlements: EvaluatedBillingEntitlement) {
  const details = {
    subscription_status: entitlements.subscription_status,
    blocking_reason: entitlements.blocking_reason
  };

  switch (entitlements.blocking_reason) {
    case 'no_subscription':
      return new AppError(
        'billing_no_subscription',
        'authorization',
        'No current subscription exists for this organization and organization writes are disabled',
        403,
        details
      );
    case 'trial_ended':
      return new AppError(
        'billing_trial_ended',
        'authorization',
        'The subscription trial has ended and organization writes are disabled',
        403,
        details
      );
    case 'suspended':
      return new AppError(
        'billing_subscription_suspended',
        'authorization',
        'The subscription is suspended and organization writes are disabled',
        403,
        details
      );
    case 'cancelled':
      return new AppError(
        'billing_subscription_cancelled',
        'authorization',
        'The subscription is cancelled and organization writes are disabled',
        403,
        details
      );
    case 'expired':
      return new AppError(
        'billing_subscription_expired',
        'authorization',
        'The subscription is expired and organization writes are disabled',
        403,
        details
      );
    default:
      return new AppError(
        'billing_feature_not_entitled',
        'authorization',
        'Current subscription is not entitled to perform this action',
        403,
        details
      );
  }
}
