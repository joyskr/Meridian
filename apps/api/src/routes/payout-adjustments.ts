import { Router } from 'express';
import type { RuntimeConfig } from '../platform/config/env.js';
import type { AuthService } from '../modules/auth/auth-service.js';
import type { BillingService } from '../modules/billing/billing-service.js';
import type { MembershipService } from '../modules/memberships/membership-service.js';
import type { OrganizationActor } from '../modules/memberships/membership-types.js';
import type { PayoutService } from '../modules/payouts/payout-service.js';
import { parseBody } from '../platform/http/validation.js';
import { requireAuthenticatedActor } from '../platform/http/authenticated-session.js';
import { requireOrganizationWriteEntitlement } from '../platform/http/organization-write-gate.js';
import { isAppError } from '../platform/http/shared-error.js';
import {
  createPayoutAdjustmentBodySchema,
  listPayoutAdjustmentsQuerySchema
} from '../modules/payouts/payout-schema.js';

type PayoutAdjustmentsRouterDependencies = {
  authService: AuthService;
  billingService: BillingService;
  membershipService: MembershipService;
  payoutService: PayoutService;
  config: RuntimeConfig;
};

export function createPayoutAdjustmentsRouter({
  authService,
  billingService,
  membershipService,
  payoutService,
  config
}: PayoutAdjustmentsRouterDependencies) {
  const router = Router();

  router.post('/payout-adjustments', async (request, response, next) => {
    let organizationActor: OrganizationActor | null = null;

    try {
      const actor = await requireAuthenticatedActor(request, authService, config);
      organizationActor = await membershipService.requireOrganizationActor(actor);
      await requireOrganizationWriteEntitlement(organizationActor, billingService);
      const body = parseBody(createPayoutAdjustmentBodySchema, request.body);
      const result = await payoutService.createAdjustment(organizationActor, {
        payoutId: body.payout_id,
        adjustmentType: body.adjustment_type,
        adjustmentAmount: body.adjustment_amount,
        reason: body.reason,
        requestMetadata: {
          method: request.method,
          path: request.path,
          request_id: response.locals.requestId ?? null
        }
      });

      response.status(201).json(result);
    } catch (error) {
      if (
        organizationActor &&
        isAppError(error) &&
        (error.code === 'validation_failed' || error.code === 'payout_adjustment_forbidden')
      ) {
        try {
          await payoutService.recordAdjustmentFailure(organizationActor, {
            entityId:
              typeof request.body?.payout_id === 'string' && request.body.payout_id.trim().length > 0
                ? request.body.payout_id.trim()
                : `request:${response.locals.requestId ?? 'unknown'}`,
            failureCategory: error.code === 'validation_failed' ? 'validation' : 'authorization',
            failureReason: error.code === 'validation_failed' ? 'invalid_payload' : 'rbac_denied',
            requestMetadata: {
              method: request.method,
              path: request.path,
              request_id: response.locals.requestId ?? null
            },
            requestPayload: request.body,
            errorDetails: error.details ?? null
          });
        } catch {
          // Preserve the original request failure even if audit persistence also fails.
        }
      }

      next(error);
    }
  });

  router.get('/payout-adjustments', async (request, response, next) => {
    try {
      const actor = await requireAuthenticatedActor(request, authService, config);
      const organizationActor = await membershipService.requireOrganizationActor(actor);
      const query = parseBody(listPayoutAdjustmentsQuerySchema, request.query);
      const result = await payoutService.listAdjustments(organizationActor, {
        payoutId: query.payout_id,
        batchId: query.batch_id
      });

      response.status(200).json(result);
    } catch (error) {
      next(error);
    }
  });

  router.get('/payout-adjustments/:adjustmentId', async (request, response, next) => {
    try {
      const actor = await requireAuthenticatedActor(request, authService, config);
      const organizationActor = await membershipService.requireOrganizationActor(actor);
      const result = await payoutService.getAdjustment(
        organizationActor,
        request.params.adjustmentId
      );

      response.status(200).json(result);
    } catch (error) {
      next(error);
    }
  });

  return router;
}
