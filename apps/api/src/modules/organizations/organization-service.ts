import { AppError } from '../../platform/http/shared-error.js';
import { createPublicId } from '../../platform/security/ids.js';
import type { AuthenticatedActor } from '../auth/auth-service.js';
import { OrganizationRepository } from './organization-repository.js';

export class OrganizationService {
  constructor(private readonly repository: OrganizationRepository) {}

  async createOrganization(actor: AuthenticatedActor, name: string) {
    const normalizedName = name.trim();

    const organization = await this.repository.withTransaction(
      async ({ organizationRepository, billingRepository }) => {
        const createdOrganization = await organizationRepository.createOrganization({
          id: createPublicId('org'),
          name: normalizedName
        });
        const createdMembership = await organizationRepository.createMembership({
          id: createPublicId('mem'),
          organizationId: createdOrganization.id,
          userId: actor.user.id,
          role: 'owner'
        });
        const bootstrapPlan = await billingRepository.findPlanById(BOOTSTRAP_PLAN_ID);

        if (!bootstrapPlan || bootstrapPlan.status !== 'active') {
          throw new AppError(
            'billing_bootstrap_plan_not_found',
            'system',
            'Platform bootstrap plan is not available',
            500
          );
        }

        const trialWindow = createBootstrapTrialWindow();
        const createdSubscription = await billingRepository.createSubscription({
          id: createPublicId('sub'),
          organizationId: createdOrganization.id,
          planId: bootstrapPlan.id,
          status: 'trialing',
          trialStartsAt: trialWindow.startsAt,
          trialEndsAt: trialWindow.endsAt,
          currentPeriodStartsAt: null,
          currentPeriodEndsAt: null,
          suspendedAt: null,
          cancelledAt: null,
          expiredAt: null
        });

        if (!createdSubscription) {
          throw new AppError(
            'billing_subscription_bootstrap_failed',
            'system',
            'Bootstrap subscription could not be created',
            500
          );
        }

        await writeBootstrapAuditLogs({
          billingRepository,
          organizationId: createdOrganization.id,
          actorUserId: actor.user.id,
          actorMembershipId: createdMembership.id,
          subscriptionId: createdSubscription.id,
          planId: bootstrapPlan.id,
          planCode: bootstrapPlan.code,
          trialStartsAt: createdSubscription.trial_starts_at,
          trialEndsAt: createdSubscription.trial_ends_at
        });

        await organizationRepository.createDefaultPublisherTierSettings(createdOrganization.id);

        await organizationRepository.setActiveOrganizationForSession(
          actor.session.id,
          createdOrganization.id
        );

        return createdOrganization;
      }
    );

    const current = await this.repository.findOrganizationForUser(actor.user.id, organization.id);

    if (!current) {
      throw new AppError(
        'organization_membership_not_found',
        'system',
        'Created organization membership could not be resolved',
        500
      );
    }

    return presentOrganizationSelection(current);
  }

  async listOrganizations(actor: AuthenticatedActor) {
    const organizations = await this.repository.listOrganizationsForUser(actor.user.id);

    return {
      organizations: organizations.map((organization) => ({
        ...presentOrganizationSelection(organization),
        current: organization.organization_id === actor.session.active_organization_id
      }))
    };
  }

  async getCurrentOrganization(actor: AuthenticatedActor) {
    if (!actor.session.active_organization_id) {
      return {
        organization: null,
        membership: null
      };
    }

    const current = await this.repository.findOrganizationForUser(
      actor.user.id,
      actor.session.active_organization_id
    );

    if (!current) {
      await this.repository.setActiveOrganizationForSession(actor.session.id, null);

      return {
        organization: null,
        membership: null
      };
    }

    return presentOrganizationSelection(current);
  }

  async selectActiveOrganization(actor: AuthenticatedActor, organizationId: string) {
    const current = await this.repository.findOrganizationForUser(actor.user.id, organizationId);

    if (!current) {
      throw new AppError(
        'organization_not_accessible',
        'authorization',
        'Organization is not available to the current user',
        403
      );
    }

    await this.repository.setActiveOrganizationForSession(actor.session.id, organizationId);

    return presentOrganizationSelection(current);
  }
}

async function writeBootstrapAuditLogs(input: {
  billingRepository: {
    createAuditLog(log: {
      id: string;
      organizationId: string;
      actorUserId: string;
      actorMembershipId: string;
      action: string;
      entityType: string;
      entityId: string;
      details: string;
    }): Promise<unknown>;
  };
  organizationId: string;
  actorUserId: string;
  actorMembershipId: string;
  subscriptionId: string;
  planId: string;
  planCode: string;
  trialStartsAt: Date | null;
  trialEndsAt: Date | null;
}) {
  const metadata = {
    source: 'organization_bootstrap',
    ownership: 'system'
  };

  await Promise.all([
    input.billingRepository.createAuditLog({
      id: createPublicId('aud'),
      organizationId: input.organizationId,
      actorUserId: input.actorUserId,
      actorMembershipId: input.actorMembershipId,
      action: 'billing_plan_assignment_changed',
      entityType: 'subscription',
      entityId: input.subscriptionId,
      details: JSON.stringify({
        before: null,
        after: {
          plan_id: input.planId,
          plan_code: input.planCode
        },
        metadata
      })
    }),
    input.billingRepository.createAuditLog({
      id: createPublicId('aud'),
      organizationId: input.organizationId,
      actorUserId: input.actorUserId,
      actorMembershipId: input.actorMembershipId,
      action: 'billing_subscription_trialing',
      entityType: 'subscription',
      entityId: input.subscriptionId,
      details: JSON.stringify({
        before: null,
        after: {
          status: 'trialing'
        },
        metadata
      })
    }),
    input.billingRepository.createAuditLog({
      id: createPublicId('aud'),
      organizationId: input.organizationId,
      actorUserId: input.actorUserId,
      actorMembershipId: input.actorMembershipId,
      action: 'billing_trial_window_changed',
      entityType: 'subscription',
      entityId: input.subscriptionId,
      details: JSON.stringify({
        before: null,
        after: {
          trial_starts_at: timestampValue(input.trialStartsAt),
          trial_ends_at: timestampValue(input.trialEndsAt)
        },
        metadata
      })
    })
  ]);
}

function createBootstrapTrialWindow(now = new Date()) {
  return {
    startsAt: now,
    endsAt: new Date(now.getTime() + BOOTSTRAP_TRIAL_WINDOW_MS)
  };
}

function timestampValue(value: Date | null) {
  return value ? value.toISOString() : null;
}

const BOOTSTRAP_PLAN_ID = 'pln_agency_starter';
const BOOTSTRAP_TRIAL_WINDOW_MS = 30 * 24 * 60 * 60 * 1000;

function presentOrganizationSelection(current: {
  organization_id: string;
  organization_name: string;
  organization_created_at: Date;
  organization_updated_at: Date;
  membership_id: string;
  membership_role: string;
  membership_status: string;
  membership_created_at: Date;
}) {
  return {
    organization: {
      id: current.organization_id,
      name: current.organization_name,
      created_at: current.organization_created_at.toISOString(),
      updated_at: current.organization_updated_at.toISOString()
    },
    membership: {
      id: current.membership_id,
      role: current.membership_role,
      status: current.membership_status,
      joined_at: current.membership_created_at.toISOString()
    }
  };
}
