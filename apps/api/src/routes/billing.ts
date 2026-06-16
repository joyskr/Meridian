import { Router } from 'express';
import type { RuntimeConfig } from '../platform/config/env.js';
import type { AuthService } from '../modules/auth/auth-service.js';
import type { BillingService } from '../modules/billing/billing-service.js';
import { updateBillingSubscriptionBodySchema } from '../modules/billing/billing-schema.js';
import type { MembershipService } from '../modules/memberships/membership-service.js';
import { requireAuthenticatedActor } from '../platform/http/authenticated-session.js';
import { parseBody } from '../platform/http/validation.js';

type BillingRouterDependencies = {
  authService: AuthService;
  billingService: BillingService;
  membershipService: MembershipService;
  config: RuntimeConfig;
};

export function createBillingRouter({
  authService,
  billingService,
  membershipService,
  config
}: BillingRouterDependencies) {
  const router = Router();

  router.get('/billing/subscription', async (request, response, next) => {
    try {
      const actor = await requireAuthenticatedActor(request, authService, config);
      const organizationActor = await membershipService.requireOrganizationActor(actor);
      const result = await billingService.getSubscription(organizationActor);

      response.status(200).json(result);
    } catch (error) {
      next(error);
    }
  });

  router.get('/billing/plans', async (request, response, next) => {
    try {
      const actor = await requireAuthenticatedActor(request, authService, config);
      const organizationActor = await membershipService.requireOrganizationActor(actor);
      const result = await billingService.listPlans(organizationActor);

      response.status(200).json(result);
    } catch (error) {
      next(error);
    }
  });

  router.get('/billing/entitlements', async (request, response, next) => {
    try {
      const actor = await requireAuthenticatedActor(request, authService, config);
      const organizationActor = await membershipService.requireOrganizationActor(actor);
      const result = await billingService.getEntitlements(organizationActor);

      response.status(200).json(result);
    } catch (error) {
      next(error);
    }
  });

  router.get('/billing/usage', async (request, response, next) => {
    try {
      const actor = await requireAuthenticatedActor(request, authService, config);
      const organizationActor = await membershipService.requireOrganizationActor(actor);
      const result = await billingService.getUsage(organizationActor);

      response.status(200).json(result);
    } catch (error) {
      next(error);
    }
  });

  router.patch('/billing/subscription', async (request, response, next) => {
    try {
      const actor = await requireAuthenticatedActor(request, authService, config);
      const organizationActor = await membershipService.requireOrganizationActor(actor);
      const body = parseBody(updateBillingSubscriptionBodySchema, request.body);
      const result = await billingService.updateSubscription(organizationActor, {
        planId: body.plan_id,
        status: body.status,
        trialStartsAt: body.trial_starts_at,
        trialEndsAt: body.trial_ends_at,
        currentPeriodStartsAt: body.current_period_starts_at,
        currentPeriodEndsAt: body.current_period_ends_at,
        suspendedAt: body.suspended_at,
        cancelledAt: body.cancelled_at,
        expiredAt: body.expired_at
      });

      response.status(200).json(result);
    } catch (error) {
      next(error);
    }
  });

  return router;
}
