import { createHash } from 'node:crypto';
import { createPublicId } from '../../platform/security/ids.js';
import { AppError } from '../../platform/http/shared-error.js';
import type { RuntimeConfig } from '../../platform/config/env.js';
import type { AuthenticatedActor } from '../auth/auth-service.js';
import { InternalRepository } from './internal-repository.js';
import type {
  InternalEntityType,
  InternalOrganizationListFilters,
  InternalSearchFilters,
  InternalUserListFilters,
  PlatformActor,
  PrivilegedAccessOutcome
} from './internal-types.js';

export class InternalService {
  constructor(
    private readonly repository: InternalRepository,
    private readonly config: RuntimeConfig
  ) {}

  requirePlatformActor(actor: AuthenticatedActor): PlatformActor {
    const normalizedEmail = actor.user.email.trim().toLowerCase();

    if (!this.config.platformAdminEmails.includes(normalizedEmail)) {
      throw new AppError(
        'internal_operations_forbidden',
        'authorization',
        'Current user cannot access internal operations',
        403
      );
    }

    return {
      user: {
        id: actor.user.id,
        email: normalizedEmail
      },
      session: {
        id: actor.session.id
      }
    };
  }

  async auditDeniedAccess(input: {
    action: string;
    targetEntityType: string;
    targetEntityId: string;
    actor: AuthenticatedActor | null;
    request: InternalRequestMetadata;
  }) {
    await this.writePrivilegedAudit({
      action: input.action,
      targetEntityType: input.targetEntityType,
      targetEntityId: input.targetEntityId,
      actor: input.actor
        ? {
            user: {
              id: input.actor.user.id,
              email: input.actor.user.email.trim().toLowerCase()
            },
            session: {
              id: input.actor.session.id
            }
          }
        : null,
      outcome: 'denied_access',
      resultCount: null,
      request: input.request
    });
  }

  async search(
    actor: PlatformActor,
    query: InternalSearchFilters,
    request: InternalRequestMetadata
  ) {
    const { rows, totalRows } = await this.repository.search(query);
    const outcome: PrivilegedAccessOutcome = rows.length === 0 ? 'empty_result' : 'success';

    await this.writePrivilegedAudit({
      action: 'internal.search',
      actor,
      targetEntityType: query.entityType === 'all' ? 'search' : query.entityType,
      targetEntityId: '*',
      outcome,
      resultCount: rows.length,
      request: {
        ...request,
        query: {
          ...request.query,
          entity_type: query.entityType,
          q: query.q
        }
      }
    });

    return {
      results: rows.map((row) => ({
        entity_type: row.entity_type,
        public_id: row.public_id,
        display_label: row.display_label,
        summary: row.summary_text
          ? {
              text: row.summary_text
            }
          : null
      })),
      filters: {
        q: query.q,
        entity_type: query.entityType === 'all' ? null : query.entityType
      },
      sorting: {
        sort_by: query.sortBy,
        sort_direction: query.sortDirection
      },
      pagination: presentPagination(query.page, query.pageSize, totalRows)
    };
  }

  async listOrganizations(
    actor: PlatformActor,
    query: InternalOrganizationListFilters,
    request: InternalRequestMetadata
  ) {
    const { rows, totalRows } = await this.repository.listOrganizations(query);
    const outcome: PrivilegedAccessOutcome = rows.length === 0 ? 'empty_result' : 'success';

    await this.writePrivilegedAudit({
      action: 'internal.organizations.list',
      actor,
      targetEntityType: 'organization',
      targetEntityId: '*',
      outcome,
      resultCount: rows.length,
      request
    });

    return {
      organizations: rows.map((row) => ({
        organization_id: row.id,
        name: row.name,
        created_at: row.created_at.toISOString(),
        updated_at: row.updated_at.toISOString()
      })),
      filters: {
        q: query.q ?? null
      },
      sorting: {
        sort_by: query.sortBy,
        sort_direction: query.sortDirection
      },
      pagination: presentPagination(query.page, query.pageSize, totalRows)
    };
  }

  async listUsers(actor: PlatformActor, query: InternalUserListFilters, request: InternalRequestMetadata) {
    const { rows, totalRows } = await this.repository.listUsers(query);
    const outcome: PrivilegedAccessOutcome = rows.length === 0 ? 'empty_result' : 'success';

    await this.writePrivilegedAudit({
      action: 'internal.users.list',
      actor,
      targetEntityType: 'user',
      targetEntityId: '*',
      outcome,
      resultCount: rows.length,
      request
    });

    return {
      users: rows.map((row) => ({
        user_id: row.id,
        email: row.email,
        email_verified: Boolean(row.email_verified_at),
        created_at: row.created_at.toISOString(),
        updated_at: row.updated_at.toISOString()
      })),
      filters: {
        q: query.q ?? null
      },
      sorting: {
        sort_by: query.sortBy,
        sort_direction: query.sortDirection
      },
      pagination: presentPagination(query.page, query.pageSize, totalRows)
    };
  }

  async getOrganization(actor: PlatformActor, organizationId: string, request: InternalRequestMetadata) {
    const organization = await this.repository.findOrganizationById(organizationId);
    await this.auditDetailResult(actor, 'internal.organization.read', 'organization', organizationId, organization, request);
    if (!organization) {
      throw new AppError('internal_organization_not_found', 'not_found', 'Organization not found', 404);
    }
    return {
      organization: {
        organization_id: organization.id,
        name: organization.name,
        created_at: organization.created_at.toISOString(),
        updated_at: organization.updated_at.toISOString()
      }
    };
  }

  async getUser(actor: PlatformActor, userId: string, request: InternalRequestMetadata) {
    const user = await this.repository.findUserById(userId);
    await this.auditDetailResult(actor, 'internal.user.read', 'user', userId, user, request);
    if (!user) {
      throw new AppError('internal_user_not_found', 'not_found', 'User not found', 404);
    }
    return {
      user: {
        user_id: user.id,
        email: user.email,
        email_verified: Boolean(user.email_verified_at),
        created_at: user.created_at.toISOString(),
        updated_at: user.updated_at.toISOString()
      }
    };
  }

  async getMembership(actor: PlatformActor, membershipId: string, request: InternalRequestMetadata) {
    const membership = await this.repository.findMembershipById(membershipId);
    await this.auditDetailResult(
      actor,
      'internal.membership.read',
      'membership',
      membershipId,
      membership,
      request
    );
    if (!membership) {
      throw new AppError('internal_membership_not_found', 'not_found', 'Membership not found', 404);
    }
    return {
      membership: {
        membership_id: membership.id,
        organization: {
          id: membership.organization_id,
          name: membership.organization_name
        },
        user: {
          id: membership.user_id,
          email: membership.user_email
        },
        role: membership.role,
        status: membership.status,
        manager_membership_id: membership.manager_membership_id,
        created_at: membership.created_at.toISOString(),
        updated_at: membership.updated_at.toISOString()
      }
    };
  }

  async getPublisher(actor: PlatformActor, publisherId: string, request: InternalRequestMetadata) {
    const publisher = await this.repository.findPublisherById(publisherId);
    await this.auditDetailResult(actor, 'internal.publisher.read', 'publisher', publisherId, publisher, request);
    if (!publisher) {
      throw new AppError('internal_publisher_not_found', 'not_found', 'Publisher not found', 404);
    }
    return {
      publisher: {
        publisher_id: publisher.id,
        organization: {
          id: publisher.organization_id,
          name: publisher.organization_name
        },
        name: publisher.name,
        website_url: publisher.website_url,
        primary_contact_name: publisher.primary_contact_name,
        primary_contact_email: publisher.primary_contact_email,
        publisher_tier: publisher.publisher_tier,
        publisher_postback_percent: publisher.publisher_postback_percent,
        status: publisher.status,
        archived_at: toIso(publisher.archived_at),
        created_at: publisher.created_at.toISOString(),
        updated_at: publisher.updated_at.toISOString()
      }
    };
  }

  async getAdvertiser(actor: PlatformActor, advertiserId: string, request: InternalRequestMetadata) {
    const advertiser = await this.repository.findAdvertiserById(advertiserId);
    await this.auditDetailResult(
      actor,
      'internal.advertiser.read',
      'advertiser',
      advertiserId,
      advertiser,
      request
    );
    if (!advertiser) {
      throw new AppError('internal_advertiser_not_found', 'not_found', 'Advertiser not found', 404);
    }
    return {
      advertiser: {
        advertiser_id: advertiser.id,
        organization: {
          id: advertiser.organization_id,
          name: advertiser.organization_name
        },
        name: advertiser.name,
        website_url: advertiser.website_url,
        primary_contact_name: advertiser.primary_contact_name,
        primary_contact_email: advertiser.primary_contact_email,
        status: advertiser.status,
        archived_at: toIso(advertiser.archived_at),
        created_at: advertiser.created_at.toISOString(),
        updated_at: advertiser.updated_at.toISOString()
      }
    };
  }

  async getOffer(actor: PlatformActor, offerId: string, request: InternalRequestMetadata) {
    const offer = await this.repository.findOfferById(offerId);
    await this.auditDetailResult(actor, 'internal.offer.read', 'offer', offerId, offer, request);
    if (!offer) {
      throw new AppError('internal_offer_not_found', 'not_found', 'Offer not found', 404);
    }
    const eventDefinitions = await this.repository.listOfferEventDefinitions(offerId);

    return {
      offer: {
        offer_id: offer.id,
        organization: {
          id: offer.organization_id,
          name: offer.organization_name
        },
        advertiser: {
          id: offer.advertiser_id,
          name: offer.advertiser_name
        },
        name: offer.name,
        description: offer.description,
        tracking_slug: offer.tracking_slug,
        terms: offer.terms,
        start_at: toIso(offer.start_at),
        end_at: toIso(offer.end_at),
        daily_cap: offer.daily_cap,
        monthly_cap: offer.monthly_cap,
        overall_cap: offer.overall_cap,
        status: offer.status,
        archived_at: toIso(offer.archived_at),
        created_at: offer.created_at.toISOString(),
        updated_at: offer.updated_at.toISOString(),
        event_definitions: eventDefinitions.map((eventDefinition) => ({
          id: eventDefinition.id,
          event_code: eventDefinition.event_code,
          event_name: eventDefinition.event_name,
          advertiser_payout: eventDefinition.advertiser_payout
        }))
      }
    };
  }

  async getOfferAssignment(actor: PlatformActor, assignmentId: string, request: InternalRequestMetadata) {
    const assignment = await this.repository.findOfferAssignmentById(assignmentId);
    await this.auditDetailResult(
      actor,
      'internal.offer_assignment.read',
      'offer_assignment',
      assignmentId,
      assignment,
      request
    );
    if (!assignment) {
      throw new AppError('internal_offer_assignment_not_found', 'not_found', 'Offer assignment not found', 404);
    }
    return {
      offer_assignment: {
        assignment_id: assignment.id,
        organization: {
          id: assignment.organization_id,
          name: assignment.organization_name
        },
        offer: {
          id: assignment.offer_id,
          name: assignment.offer_name
        },
        publisher: {
          id: assignment.publisher_id,
          name: assignment.publisher_name
        },
        conversion_visibility_percent: assignment.conversion_visibility_percent,
        postback_percent: assignment.postback_percent,
        status: assignment.status,
        archived_at: toIso(assignment.archived_at),
        redirect_url: assignment.redirect_url,
        created_at: assignment.created_at.toISOString(),
        updated_at: assignment.updated_at.toISOString()
      }
    };
  }

  async getClick(actor: PlatformActor, clickId: string, request: InternalRequestMetadata) {
    const click = await this.repository.findClickById(clickId);
    await this.auditDetailResult(actor, 'internal.click.read', 'click', clickId, click, request);
    if (!click) {
      throw new AppError('internal_click_not_found', 'not_found', 'Click not found', 404);
    }
    return {
      click: {
        click_id: click.id,
        organization: {
          id: click.organization_id,
          name: click.organization_name
        },
        assignment: {
          id: click.offer_assignment_id
        },
        offer: {
          id: click.offer_id,
          name: click.offer_name
        },
        publisher: {
          id: click.publisher_id,
          name: click.publisher_name
        },
        advertiser: {
          id: click.advertiser_id,
          name: click.advertiser_name
        },
        tracking_resolution_status: click.tracking_resolution_status,
        resolved_redirect_url: click.resolved_redirect_url,
        request_metadata: {
          ip_hash: click.request_ip_hash,
          attribution: {
            sub1: click.attribution_sub1,
            sub2: click.attribution_sub2,
            sub3: click.attribution_sub3,
            sub4: click.attribution_sub4,
            sub5: click.attribution_sub5,
            utm_source: click.attribution_utm_source,
            utm_medium: click.attribution_utm_medium,
            utm_campaign: click.attribution_utm_campaign,
            utm_content: click.attribution_utm_content,
            utm_term: click.attribution_utm_term
          },
          user_agent: click.request_user_agent,
          referer: click.request_referer,
          request_id: click.request_id
        },
        clicked_at: click.clicked_at.toISOString(),
        created_at: click.created_at.toISOString()
      }
    };
  }

  async getConversion(actor: PlatformActor, conversionId: string, request: InternalRequestMetadata) {
    const conversion = await this.repository.findConversionById(conversionId);
    await this.auditDetailResult(
      actor,
      'internal.conversion.read',
      'conversion',
      conversionId,
      conversion,
      request
    );
    if (!conversion) {
      throw new AppError('internal_conversion_not_found', 'not_found', 'Conversion not found', 404);
    }
    return {
      conversion: {
        conversion_id: conversion.id,
        organization: {
          id: conversion.organization_id,
          name: conversion.organization_name
        },
        advertiser: {
          id: conversion.advertiser_id,
          name: conversion.advertiser_name
        },
        assignment: conversion.offer_assignment_id
          ? {
              id: conversion.offer_assignment_id
            }
          : null,
        click: conversion.click_id ? { id: conversion.click_id } : null,
        offer: conversion.offer_id
          ? {
              id: conversion.offer_id,
              name: conversion.offer_name
            }
          : null,
        publisher: conversion.publisher_id
          ? {
              id: conversion.publisher_id,
              name: conversion.publisher_name
            }
          : null,
        source_surface: conversion.source_surface,
        event_type: conversion.event_type,
        external_event_id: conversion.external_event_id,
        idempotency_key: conversion.idempotency_key,
        status: conversion.status,
        rejection_reason: conversion.rejection_reason,
        occurred_at: toIso(conversion.occurred_at),
        received_at: conversion.received_at.toISOString(),
        finalized_at: toIso(conversion.finalized_at),
        financial_snapshot: {
          advertiser_payout: conversion.advertiser_payout,
          publisher_payout: conversion.publisher_payout,
          publisher_payout_source: conversion.publisher_payout_source,
          publisher_tier: conversion.publisher_tier,
          publisher_tier_percent: conversion.publisher_tier_percent,
          assignment_override_amount: conversion.assignment_override_amount
        },
        visibility_snapshot: {
          conversion_visibility_percent: conversion.conversion_visibility_percent,
          conversion_visible_to_publisher: conversion.conversion_visible_to_publisher
        },
        postback_snapshot: {
          publisher_postback_percent: conversion.publisher_postback_percent,
          assignment_postback_percent: conversion.assignment_postback_percent,
          effective_postback_percent: conversion.effective_postback_percent,
          postback_eligible: conversion.postback_eligible
        },
        created_at: conversion.created_at.toISOString(),
        updated_at: conversion.updated_at.toISOString()
      }
    };
  }

  async getPayout(actor: PlatformActor, payoutId: string, request: InternalRequestMetadata) {
    const payout = await this.repository.findPayoutById(payoutId);
    await this.auditDetailResult(actor, 'internal.payout.read', 'payout', payoutId, payout, request);
    if (!payout) {
      throw new AppError('internal_payout_not_found', 'not_found', 'Payout not found', 404);
    }
    return {
      payout: {
        payout_id: payout.id,
        batch: {
          id: payout.batch_id,
          status: payout.batch_status
        },
        organization: {
          id: payout.organization_id,
          name: payout.organization_name
        },
        conversion: {
          id: payout.conversion_id
        },
        click: {
          id: payout.click_id
        },
        offer: {
          id: payout.offer_id,
          name: payout.offer_name
        },
        assignment: {
          id: payout.offer_assignment_id
        },
        publisher: {
          id: payout.publisher_id,
          name: payout.publisher_name
        },
        advertiser: {
          id: payout.advertiser_id,
          name: payout.advertiser_name
        },
        event_type: payout.event_type,
        source_surface: payout.source_surface,
        finalized_at: payout.finalized_at.toISOString(),
        advertiser_payout: payout.advertiser_payout,
        publisher_payout: payout.publisher_payout,
        publisher_payout_source: payout.publisher_payout_source,
        publisher_tier: payout.publisher_tier,
        publisher_tier_percent: payout.publisher_tier_percent,
        assignment_override_amount: payout.assignment_override_amount,
        created_at: payout.created_at.toISOString()
      }
    };
  }

  async getPayoutBatch(actor: PlatformActor, batchId: string, request: InternalRequestMetadata) {
    const batch = await this.repository.findPayoutBatchById(batchId);
    await this.auditDetailResult(
      actor,
      'internal.payout_batch.read',
      'payout_batch',
      batchId,
      batch,
      request
    );
    if (!batch) {
      throw new AppError('internal_payout_batch_not_found', 'not_found', 'Payout batch not found', 404);
    }
    return {
      payout_batch: {
        batch_id: batch.id,
        organization: {
          id: batch.organization_id,
          name: batch.organization_name
        },
        status: batch.status,
        approved_at: toIso(batch.approved_at),
        exported_at: toIso(batch.exported_at),
        reconciled_at: toIso(batch.reconciled_at),
        original_publisher_total: batch.original_publisher_total,
        effective_publisher_total: batch.effective_publisher_total,
        payout_count: batch.payout_count,
        created_at: batch.created_at.toISOString(),
        updated_at: batch.updated_at.toISOString()
      }
    };
  }

  async getPayoutAdjustment(actor: PlatformActor, adjustmentId: string, request: InternalRequestMetadata) {
    const adjustment = await this.repository.findPayoutAdjustmentById(adjustmentId);
    await this.auditDetailResult(
      actor,
      'internal.payout_adjustment.read',
      'payout_adjustment',
      adjustmentId,
      adjustment,
      request
    );
    if (!adjustment) {
      throw new AppError(
        'internal_payout_adjustment_not_found',
        'not_found',
        'Payout adjustment not found',
        404
      );
    }
    return {
      payout_adjustment: {
        adjustment_id: adjustment.id,
        organization: {
          id: adjustment.organization_id,
          name: adjustment.organization_name
        },
        payout: {
          id: adjustment.payout_id
        },
        batch: {
          id: adjustment.batch_id
        },
        conversion: {
          id: adjustment.conversion_id
        },
        publisher: {
          id: adjustment.publisher_id,
          name: adjustment.publisher_name
        },
        original_publisher_payout: adjustment.original_publisher_payout,
        adjustment_type: adjustment.adjustment_type,
        adjustment_amount: adjustment.adjustment_amount,
        reason: adjustment.reason,
        created_by_membership_id: adjustment.created_by_membership_id,
        created_at: adjustment.created_at.toISOString()
      }
    };
  }

  async getSubscription(actor: PlatformActor, subscriptionId: string, request: InternalRequestMetadata) {
    const subscription = await this.repository.findSubscriptionById(subscriptionId);
    await this.auditDetailResult(
      actor,
      'internal.subscription.read',
      'subscription',
      subscriptionId,
      subscription,
      request
    );
    if (!subscription) {
      throw new AppError('internal_subscription_not_found', 'not_found', 'Subscription not found', 404);
    }
    return {
      subscription: {
        subscription_id: subscription.id,
        organization: {
          id: subscription.organization_id,
          name: subscription.organization_name
        },
        plan: {
          id: subscription.plan_id,
          code: subscription.plan_code,
          name: subscription.plan_name,
          status: subscription.plan_status
        },
        status: subscription.status,
        trial_starts_at: toIso(subscription.trial_starts_at),
        trial_ends_at: toIso(subscription.trial_ends_at),
        current_period_starts_at: toIso(subscription.current_period_starts_at),
        current_period_ends_at: toIso(subscription.current_period_ends_at),
        suspended_at: toIso(subscription.suspended_at),
        cancelled_at: toIso(subscription.cancelled_at),
        expired_at: toIso(subscription.expired_at),
        created_at: subscription.created_at.toISOString(),
        updated_at: subscription.updated_at.toISOString()
      }
    };
  }

  private async auditDetailResult(
    actor: PlatformActor,
    action: string,
    entityType: InternalEntityType,
    entityId: string,
    entity: object | null,
    request: InternalRequestMetadata
  ) {
    await this.writePrivilegedAudit({
      action,
      actor,
      targetEntityType: entityType,
      targetEntityId: entityId,
      outcome: entity ? 'success' : 'not_found',
      resultCount: entity ? 1 : 0,
      request
    });
  }

  private async writePrivilegedAudit(input: {
    action: string;
    actor: PlatformActor | null;
    targetEntityType: string;
    targetEntityId: string;
    outcome: PrivilegedAccessOutcome;
    resultCount: number | null;
    request: InternalRequestMetadata;
  }) {
    await this.repository.createPrivilegedAuditLog({
      id: createPublicId('pia'),
      actorUserId: input.actor?.user.id ?? null,
      actorEmail: input.actor?.user.email ?? null,
      action: input.action,
      targetEntityType: input.targetEntityType,
      targetEntityId: input.targetEntityId,
      outcome: input.outcome,
      resultCount: input.resultCount,
      requestMetadata: JSON.stringify({
        ...input.request,
        actor: input.actor
          ? {
              user_id: input.actor.user.id,
              email: input.actor.user.email,
              session_id: input.actor.session.id
            }
          : null
      })
    });
  }
}

export type InternalRequestMetadata = {
  request_id: string | null;
  method: string;
  path: string;
  query: Record<string, string | string[] | null>;
  ip_hash: string | null;
  user_agent: string | null;
  referer: string | null;
};

export function buildInternalRequestMetadata(input: {
  requestId: string | null;
  method: string;
  path: string;
  query: Record<string, unknown>;
  ipAddress: string | null;
  userAgent: string | null;
  referer: string | null;
  secret: string;
}): InternalRequestMetadata {
  return {
    request_id: input.requestId,
    method: input.method,
    path: input.path,
    query: normalizeQuery(input.query),
    ip_hash: hashIpAddress(input.ipAddress, input.secret),
    user_agent: input.userAgent,
    referer: input.referer
  };
}

function normalizeQuery(query: Record<string, unknown>) {
  const entries = Object.entries(query)
    .filter(([, value]) => value !== undefined)
    .map(([key, value]) => [key, normalizeQueryValue(value)] as const);
  return Object.fromEntries(entries);
}

function normalizeQueryValue(value: unknown): string | string[] | null {
  if (value == null) {
    return null;
  }
  if (Array.isArray(value)) {
    return value.map((item) => String(item));
  }
  return String(value);
}

function hashIpAddress(ipAddress: string | null, secret: string) {
  if (!ipAddress) {
    return null;
  }

  return createHash('sha256').update(`${secret}:${ipAddress}`).digest('hex');
}

function presentPagination(page: number, pageSize: number, totalRows: number) {
  return {
    page,
    page_size: pageSize,
    total_rows: totalRows,
    total_pages: totalRows === 0 ? 0 : Math.ceil(totalRows / pageSize)
  };
}

function toIso(value: Date | null) {
  return value ? value.toISOString() : null;
}
