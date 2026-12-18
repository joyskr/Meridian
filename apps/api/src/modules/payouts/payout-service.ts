import { AppError } from '../../platform/http/shared-error.js';
import { createPublicId } from '../../platform/security/ids.js';
import type { OrganizationActor } from '../memberships/membership-types.js';
import { PayoutRepository } from './payout-repository.js';
import type {
  PayoutAdjustmentRecord,
  PayoutAdjustmentType,
  PayoutAdjustmentWithRelationsRecord,
  PayoutBatchStatus,
  PayoutEligibleConversionRecord,
  PayoutWithRelationsRecord
} from './payout-types.js';

export class PayoutService {
  constructor(private readonly repository: PayoutRepository) {}

  async previewBatch(actor: OrganizationActor) {
    ensurePayoutManageAllowed(actor, 'preview');

    const payouts = await this.repository.listEligibleFinalizedConversions(actor.organizationId);

    return {
      preview: presentPreview(payouts)
    };
  }

  async createBatch(actor: OrganizationActor) {
    ensurePayoutManageAllowed(actor, 'create');

    try {
      const batchId = await this.repository.withTransaction(async (repository) => {
        const lockedAdvertisers = await repository.lockAdvertisers(actor.organizationId);
        const eligible = await repository.listEligibleFinalizedConversions(actor.organizationId, lockedAdvertisers);

        if (eligible.length === 0) {
          throw new AppError(
            'payout_batch_empty',
            'business_rule',
            'No finalized conversions are currently eligible for payout',
            422
          );
        }

        const batch = await repository.createBatch({
          id: createPublicId('pbt'),
          organizationId: actor.organizationId,
          status: 'draft'
        });

        await repository.createPayouts(
          actor.organizationId,
          batch.id,
          eligible.map((conversion) => ({
            id: createPublicId('pay'),
            conversionId: conversion.conversion_id,
            clickId: conversion.click_id,
            offerId: conversion.offer_id,
            offerAssignmentId: conversion.offer_assignment_id,
            publisherId: conversion.publisher_id,
            advertiserId: conversion.advertiser_id,
            eventType: conversion.event_type,
            sourceSurface: conversion.source_surface,
            finalizedAt: conversion.finalized_at,
            advertiserPayout: conversion.advertiser_payout,
            publisherPayout: conversion.publisher_payout,
            publisherPayoutSource: conversion.publisher_payout_source,
            publisherTier: conversion.publisher_tier,
            publisherTierPercent: conversion.publisher_tier_percent,
            assignmentOverrideAmount: conversion.assignment_override_amount
          }))
        );

        await repository.createAuditLog({
          id: createPublicId('aud'),
          organizationId: actor.organizationId,
          actorUserId: actor.user.id,
          actorMembershipId: actor.membership.id,
          action: 'payout_batch_create',
          entityType: 'payout_batch',
          entityId: batch.id,
          details: JSON.stringify({
            status: 'draft',
            payout_count: eligible.length,
            advertiser_payout_total: sumMoney(eligible.map((item) => item.advertiser_payout)),
            publisher_payout_total: sumMoney(eligible.map((item) => item.publisher_payout))
          })
        });

        return batch.id;
      });

      return this.getBatch(actor, batchId);
    } catch (error) {
      if (isUniqueViolation(error)) {
        throw new AppError(
          'payout_batch_conflict',
          'conflict',
          'Payout batch creation conflicted with another payout reservation',
          409
        );
      }

      throw error;
    }
  }

  async listBatches(actor: OrganizationActor, status: PayoutBatchStatus | 'all') {
    ensurePayoutReadAllowed(actor);

    const batches = await this.repository.listBatches(actor.organizationId, status);

    return {
      batches: batches.map(presentBatchSummary)
    };
  }

  async getBatch(actor: OrganizationActor, batchId: string) {
    ensurePayoutReadAllowed(actor);

    const batch = await this.requireBatch(actor.organizationId, batchId);
    const payouts = await this.repository.listBatchPayouts(batch.id);

    return {
      batch: presentBatchDetail(batch, payouts)
    };
  }

  async deleteDraftBatch(actor: OrganizationActor, batchId: string) {
    ensurePayoutManageAllowed(actor, 'delete');

    await this.repository.withTransaction(async (repository) => {
      const batch = await this.requireBatchFromRepository(repository, actor.organizationId, batchId);

      if (batch.status !== 'draft') {
        throw new AppError(
          'payout_batch_delete_invalid_state',
          'business_rule',
          'Only draft payout batches may be deleted',
          422
        );
      }

      await repository.createAuditLog({
        id: createPublicId('aud'),
        organizationId: actor.organizationId,
        actorUserId: actor.user.id,
        actorMembershipId: actor.membership.id,
        action: 'payout_batch_delete',
        entityType: 'payout_batch',
        entityId: batch.id,
        details: JSON.stringify({
          status: batch.status,
          payout_count: batch.payout_count,
          advertiser_payout_total: normalizeMoney(batch.advertiser_payout_total),
          original_publisher_total: normalizeMoney(batch.original_publisher_total),
          effective_publisher_total: normalizeMoney(batch.effective_publisher_total)
        })
      });

      await repository.deleteDraftBatch(batch.id);
    });
  }

  async approveBatch(actor: OrganizationActor, batchId: string) {
    ensurePayoutManageAllowed(actor, 'approve');

    const batch = await this.requireBatch(actor.organizationId, batchId);

    if (batch.status === 'approved') {
      return this.getBatch(actor, batch.id);
    }

    if (batch.status !== 'draft') {
      throw new AppError(
        'payout_batch_approve_invalid_state',
        'business_rule',
        'Only draft payout batches may be approved',
        422
      );
    }

    await this.repository.withTransaction(async (repository) => {
      await repository.approveBatch(batch.id, new Date());
      await repository.createAuditLog({
        id: createPublicId('aud'),
        organizationId: actor.organizationId,
        actorUserId: actor.user.id,
        actorMembershipId: actor.membership.id,
        action: 'payout_batch_approve',
        entityType: 'payout_batch',
        entityId: batch.id,
        details: JSON.stringify({
          previous_status: batch.status,
          next_status: 'approved'
        })
      });
    });

    return this.getBatch(actor, batch.id);
  }

  async exportBatch(actor: OrganizationActor, batchId: string) {
    ensurePayoutManageAllowed(actor, 'export');

    const batch = await this.requireBatch(actor.organizationId, batchId);

    if (batch.status === 'exported') {
      return this.getBatch(actor, batch.id);
    }

    if (batch.status !== 'approved') {
      throw new AppError(
        'payout_batch_export_invalid_state',
        'business_rule',
        'Only approved payout batches may be exported',
        422
      );
    }

    await this.repository.withTransaction(async (repository) => {
      await repository.exportBatch(batch.id, new Date());
      await repository.createAuditLog({
        id: createPublicId('aud'),
        organizationId: actor.organizationId,
        actorUserId: actor.user.id,
        actorMembershipId: actor.membership.id,
        action: 'payout_batch_export',
        entityType: 'payout_batch',
        entityId: batch.id,
        details: JSON.stringify({
          previous_status: batch.status,
          next_status: 'exported'
        })
      });
    });

    return this.getBatch(actor, batch.id);
  }

  async reconcileBatch(actor: OrganizationActor, batchId: string) {
    ensurePayoutManageAllowed(actor, 'reconcile');

    const batch = await this.requireBatch(actor.organizationId, batchId);

    if (batch.status === 'reconciled') {
      return this.getBatch(actor, batch.id);
    }

    if (batch.status !== 'exported') {
      throw new AppError(
        'payout_batch_reconcile_invalid_state',
        'business_rule',
        'Only exported payout batches may be reconciled',
        422
      );
    }

    await this.repository.withTransaction(async (repository) => {
      await repository.reconcileBatch(batch.id, new Date());
      await repository.createAuditLog({
        id: createPublicId('aud'),
        organizationId: actor.organizationId,
        actorUserId: actor.user.id,
        actorMembershipId: actor.membership.id,
        action: 'payout_batch_reconcile',
        entityType: 'payout_batch',
        entityId: batch.id,
        details: JSON.stringify({
          previous_status: batch.status,
          next_status: 'reconciled'
        })
      });
    });

    return this.getBatch(actor, batch.id);
  }

  async listPayouts(actor: OrganizationActor, filters: { batchId?: string }) {
    ensurePayoutReadAllowed(actor);

    const payouts = await this.repository.listPayouts(actor.organizationId, filters);

    return {
      payouts: payouts.map(presentPayoutSummary)
    };
  }

  async getPayout(actor: OrganizationActor, payoutId: string) {
    ensurePayoutReadAllowed(actor);

    const payout = await this.repository.findPayout(actor.organizationId, payoutId);

    if (!payout) {
      throw new AppError('payout_not_found', 'not_found', 'Payout not found', 404);
    }

    const adjustments = await this.repository.listAdjustmentsByPayoutId(
      actor.organizationId,
      payout.id
    );

    return {
      payout: presentPayoutDetail(payout, adjustments)
    };
  }

  async listAdjustments(
    actor: OrganizationActor,
    filters: { payoutId?: string; batchId?: string }
  ) {
    ensurePayoutReadAllowed(actor);

    const adjustments = await this.repository.listAdjustments(actor.organizationId, filters);

    return {
      adjustments: adjustments.map(presentAdjustment)
    };
  }

  async getAdjustment(actor: OrganizationActor, adjustmentId: string) {
    ensurePayoutReadAllowed(actor);

    const adjustment = await this.repository.findAdjustment(actor.organizationId, adjustmentId);

    if (!adjustment) {
      throw new AppError(
        'payout_adjustment_not_found',
        'not_found',
        'Payout adjustment not found',
        404
      );
    }

    return {
      adjustment: presentAdjustment(adjustment)
    };
  }

  async createAdjustment(
    actor: OrganizationActor,
    input: {
      payoutId: string;
      adjustmentType: PayoutAdjustmentType;
      adjustmentAmount: string;
      reason: string;
      requestMetadata?: AdjustmentFailureRequestMetadata;
    }
  ) {
    ensurePayoutAdjustAllowed(actor);

    const result = await this.repository.withTransaction(async (repository) => {
      await repository.lockPayout(actor.organizationId,input.payoutId);
      const payout = await repository.findPayout(actor.organizationId, input.payoutId);

      if (!payout) {
        await this.createAdjustmentFailureAuditLog(repository, actor, {
          entityId: input.payoutId,
          failureCategory: 'not_found',
          failureReason: 'payout_not_found',
          requestMetadata: input.requestMetadata,
          requestPayload: {
            payout_id: input.payoutId,
            adjustment_type: input.adjustmentType,
            adjustment_amount: input.adjustmentAmount,
            reason: input.reason
          }
        });

        return {
          ok: false as const,
          status: 404 as const,
          code: 'payout_adjustment_not_found',
          message: 'Payout not found'
        };
      }

      if (payout.batch_status === 'draft') {
        await this.createAdjustmentFailureAuditLog(repository, actor, {
          entityId: payout.id,
          failureCategory: 'business_rule',
          failureReason: 'draft_batch_adjustment_forbidden',
          requestMetadata: input.requestMetadata,
          requestPayload: {
            payout_id: input.payoutId,
            adjustment_type: input.adjustmentType,
            adjustment_amount: input.adjustmentAmount,
            reason: input.reason
          }
        });

        return {
          ok: false as const,
          status: 422 as const,
          code: 'payout_adjustment_draft_batch_forbidden',
          message: 'Payout adjustments are allowed only after the batch leaves draft'
        };
      }

      const normalizedAmount = normalizeMoney(input.adjustmentAmount);

      if (moneyToCents(normalizedAmount) <= 0) {
        await this.createAdjustmentFailureAuditLog(repository, actor, {
          entityId: payout.id,
          failureCategory: 'validation',
          failureReason: 'invalid_amount',
          requestMetadata: input.requestMetadata,
          requestPayload: {
            payout_id: input.payoutId,
            adjustment_type: input.adjustmentType,
            adjustment_amount: input.adjustmentAmount,
            reason: input.reason
          }
        });

        return {
          ok: false as const,
          status: 422 as const,
          code: 'payout_adjustment_invalid_amount',
          message: 'Adjustment amount must be positive'
        };
      }

      const adjustment = await repository.createPayoutAdjustment({
        id: createPublicId('adj'),
        organizationId: actor.organizationId,
        payoutId: payout.id,
        batchId: payout.batch_id,
        conversionId: payout.conversion_id,
        publisherId: payout.publisher_id,
        originalPublisherPayout: payout.publisher_payout,
        adjustmentType: input.adjustmentType,
        adjustmentAmount: normalizedAmount,
        reason: input.reason,
        createdByMembershipId: actor.membership.id
      });

      await repository.createAuditLog({
        id: createPublicId('aud'),
        organizationId: actor.organizationId,
        actorUserId: actor.user.id,
        actorMembershipId: actor.membership.id,
        action: 'payout_adjustment_create',
        entityType: 'payout_adjustment',
        entityId: adjustment.id,
        details: JSON.stringify({
          payout_id: adjustment.payout_id,
          batch_id: adjustment.batch_id,
          conversion_id: adjustment.conversion_id,
          publisher_id: adjustment.publisher_id,
          original_publisher_payout: normalizeMoney(adjustment.original_publisher_payout),
          adjustment_type: adjustment.adjustment_type,
          adjustment_amount: normalizeMoney(adjustment.adjustment_amount),
          reason: adjustment.reason,
          created_by_membership_id: adjustment.created_by_membership_id
        })
      });

      const refreshedAdjustment = await repository.findAdjustment(actor.organizationId, adjustment.id);
      const refreshedPayout = await repository.findPayout(actor.organizationId, payout.id);
      const payoutAdjustments = await repository.listAdjustmentsByPayoutId(
        actor.organizationId,
        payout.id
      );

      if (!refreshedAdjustment || !refreshedPayout) {
        throw new AppError(
          'payout_adjustment_create_failed',
          'system',
          'Payout adjustment could not be reloaded after creation',
          500
        );
      }

      return {
        ok: true as const,
        adjustment: presentAdjustment(refreshedAdjustment),
        payout: presentPayoutDetail(refreshedPayout, payoutAdjustments)
      };
    });

    if (!result.ok) {
      throw new AppError(
        result.code,
        result.status === 404 ? 'not_found' : 'business_rule',
        result.message,
        result.status
      );
    }

    return {
      adjustment: result.adjustment,
      payout: result.payout
    };
  }

  async recordAdjustmentFailure(
    actor: OrganizationActor,
    input: {
      entityId: string;
      failureCategory: 'authorization' | 'validation' | 'business_rule' | 'not_found';
      failureReason: string;
      requestMetadata: AdjustmentFailureRequestMetadata;
      requestPayload?: unknown;
      errorDetails?: unknown;
    }
  ) {
    await this.createAdjustmentFailureAuditLog(this.repository, actor, input);
  }

  private async requireBatch(organizationId: string, batchId: string) {
    const batch = await this.repository.findBatchSummary(organizationId, batchId);

    if (!batch) {
      throw new AppError('payout_batch_not_found', 'not_found', 'Payout batch not found', 404);
    }

    return batch;
  }

  private async requireBatchFromRepository(
    repository: PayoutRepository,
    organizationId: string,
    batchId: string
  ) {
    const batch = await repository.findBatchSummary(organizationId, batchId);

    if (!batch) {
      throw new AppError('payout_batch_not_found', 'not_found', 'Payout batch not found', 404);
    }

    return batch;
  }

  private async createAdjustmentFailureAuditLog(
    repository: PayoutRepository,
    actor: OrganizationActor,
    input: {
      entityId: string;
      failureCategory: 'authorization' | 'validation' | 'business_rule' | 'not_found';
      failureReason: string;
      requestMetadata?: AdjustmentFailureRequestMetadata;
      requestPayload?: unknown;
      errorDetails?: unknown;
    }
  ) {
    await repository.createAuditLog({
      id: createPublicId('aud'),
      organizationId: actor.organizationId,
      actorUserId: actor.user.id,
      actorMembershipId: actor.membership.id,
      action: 'payout_adjustment_create_failed',
      entityType: 'payout_adjustment',
      entityId: input.entityId,
      details: JSON.stringify({
        outcome: 'failed',
        failure_category: input.failureCategory,
        failure_reason: input.failureReason,
        actor: {
          user_id: actor.user.id,
          email: actor.user.email,
          membership_id: actor.membership.id,
          role: actor.membership.role
        },
        request_metadata: input.requestMetadata ?? null,
        request: input.requestPayload ?? null,
        error_details: input.errorDetails ?? null
      })
    });
  }
}

type AdjustmentFailureRequestMetadata = {
  method: string;
  path: string;
  request_id: string | null;
};

function ensurePayoutReadAllowed(actor: OrganizationActor) {
  if (
    actor.membership.role === 'owner' ||
    actor.membership.role === 'admin' ||
    actor.membership.role === 'manager' ||
    actor.membership.role === 'analyst'
  ) {
    return;
  }

  throw new AppError(
    'payout_read_forbidden',
    'authorization',
    'Current membership cannot read payouts',
    403
  );
}

function ensurePayoutManageAllowed(
  actor: OrganizationActor,
  action: 'preview' | 'create' | 'delete' | 'approve' | 'export' | 'reconcile'
) {
  if (actor.membership.role === 'owner' || actor.membership.role === 'admin') {
    return;
  }

  throw new AppError(
    `payout_${action}_forbidden`,
    'authorization',
    'Current membership cannot manage payout batches',
    403
  );
}

function ensurePayoutAdjustAllowed(actor: OrganizationActor) {
  if (actor.membership.role === 'owner' || actor.membership.role === 'admin') {
    return;
  }

  throw new AppError(
    'payout_adjustment_forbidden',
    'authorization',
    'Current membership cannot create payout adjustments',
    403
  );
}

function presentPreview(payouts: PayoutEligibleConversionRecord[]) {
  return {
    payout_count: payouts.length,
    advertiser_payout_total: sumMoney(payouts.map((payout) => payout.advertiser_payout)),
    publisher_payout_total: sumMoney(payouts.map((payout) => payout.publisher_payout)),
    payouts: payouts.map(presentPreviewItem)
  };
}

function presentPreviewItem(payout: PayoutEligibleConversionRecord) {
  return {
    conversion_id: payout.conversion_id,
    click_id: payout.click_id,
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
    financial_snapshot: {
      advertiser_payout: normalizeMoney(payout.advertiser_payout),
      publisher_payout: normalizeMoney(payout.publisher_payout),
      publisher_payout_source: payout.publisher_payout_source,
      publisher_tier: payout.publisher_tier,
      publisher_tier_percent: payout.publisher_tier_percent,
      assignment_override_amount: presentMoney(payout.assignment_override_amount)
    }
  };
}

function presentBatchSummary(batch: {
  id: string;
  status: PayoutBatchStatus;
  payout_count: number;
  advertiser_payout_total: string;
  original_publisher_total: string;
  effective_publisher_total: string;
  created_at: Date;
  approved_at: Date | null;
  exported_at: Date | null;
  reconciled_at: Date | null;
}) {
  return {
    id: batch.id,
    status: batch.status,
    payout_count: batch.payout_count,
    advertiser_payout_total: normalizeMoney(batch.advertiser_payout_total),
    original_publisher_total: normalizeMoney(batch.original_publisher_total),
    effective_publisher_total: normalizeMoney(batch.effective_publisher_total),
    created_at: batch.created_at.toISOString(),
    approved_at: batch.approved_at ? batch.approved_at.toISOString() : null,
    exported_at: batch.exported_at ? batch.exported_at.toISOString() : null,
    reconciled_at: batch.reconciled_at ? batch.reconciled_at.toISOString() : null
  };
}

function presentBatchDetail(
  batch: {
    id: string;
    status: PayoutBatchStatus;
    payout_count: number;
    advertiser_payout_total: string;
    original_publisher_total: string;
    effective_publisher_total: string;
    created_at: Date;
    approved_at: Date | null;
    exported_at: Date | null;
    reconciled_at: Date | null;
  },
  payouts: PayoutWithRelationsRecord[]
) {
  return {
    ...presentBatchSummary(batch),
    payouts: payouts.map((payout) => presentPayoutDetail(payout))
  };
}

function presentPayoutSummary(payout: PayoutWithRelationsRecord) {
  return {
    id: payout.id,
    batch_id: payout.batch_id,
    batch_status: payout.batch_status,
    conversion_id: payout.conversion_id,
    click_id: payout.click_id,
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
    advertiser_payout: normalizeMoney(payout.advertiser_payout),
    publisher_payout: normalizeMoney(payout.publisher_payout),
    effective_publisher_payout: normalizeMoney(payout.effective_publisher_payout),
    created_at: payout.created_at.toISOString()
  };
}

function presentPayoutDetail(
  payout: PayoutWithRelationsRecord,
  adjustments: PayoutAdjustmentRecord[] = []
) {
  return {
    ...presentPayoutSummary(payout),
    original_publisher_payout: normalizeMoney(payout.publisher_payout),
    publisher_payout_source: payout.publisher_payout_source,
    publisher_tier: payout.publisher_tier,
    publisher_tier_percent: payout.publisher_tier_percent,
    assignment_override_amount: presentMoney(payout.assignment_override_amount),
    adjustments: adjustments.map(presentAdjustment)
  };
}

function presentAdjustment(adjustment: PayoutAdjustmentWithRelationsRecord | PayoutAdjustmentRecord) {
  return {
    id: adjustment.id,
    payout_id: adjustment.payout_id,
    batch_id: adjustment.batch_id,
    conversion_id: adjustment.conversion_id,
    publisher_id: adjustment.publisher_id,
    original_publisher_payout: normalizeMoney(adjustment.original_publisher_payout),
    adjustment_type: adjustment.adjustment_type,
    adjustment_amount: normalizeMoney(adjustment.adjustment_amount),
    reason: adjustment.reason,
    created_by_membership_id: adjustment.created_by_membership_id,
    created_at: adjustment.created_at.toISOString()
  };
}

function isUniqueViolation(error: unknown) {
  return typeof error === 'object' && error !== null && 'code' in error && error.code === '23505';
}

function sumMoney(values: string[]) {
  const cents = values.reduce((sum, value) => sum + moneyToCents(value), 0);
  return centsToMoney(cents);
}

function normalizeMoney(value: string | number) {
  return centsToMoney(moneyToCents(value));
}

function presentMoney(value: string | number | null) {
  return value == null ? null : normalizeMoney(value);
}

function moneyToCents(value: string | number) {
  const normalized = String(value).trim();
  const [wholePart, decimalPart = ''] = normalized.split('.');
  const whole = Number.parseInt(wholePart, 10);
  const decimals = Number.parseInt(decimalPart.padEnd(2, '0').slice(0, 2), 10);
  return whole * 100 + decimals;
}

function centsToMoney(cents: number) {
  const sign = cents < 0 ? '-' : '';
  const absolute = Math.abs(cents);
  const whole = Math.floor(absolute / 100);
  const decimals = String(absolute % 100).padStart(2, '0');
  return `${sign}${whole}.${decimals}`;
}
