import { validateProfile, checkImportOrganization } from '../modules/profile.js';
import { Router } from 'express';
import type { RuntimeConfig } from '../platform/config/env.js';
import type { AuthService } from '../modules/auth/auth-service.js';
import type { BillingService } from '../modules/billing/billing-service.js';
import type { MembershipService } from '../modules/memberships/membership-service.js';
import type { AdvertiserService } from '../modules/advertisers/advertiser-service.js';
import { parseBody } from '../platform/http/validation.js';
import { requireAuthenticatedActor } from '../platform/http/authenticated-session.js';
import { requireOrganizationWriteEntitlement } from '../platform/http/organization-write-gate.js';
import {
  createAdvertiserSchema,
  listAdvertisersQuerySchema,
  updateAdvertiserSchema
} from '../modules/advertisers/advertiser-schema.js';

type AdvertisersRouterDependencies = {
  authService: AuthService;
  billingService: BillingService;
  membershipService: MembershipService;
  advertiserService: AdvertiserService;
  config: RuntimeConfig;
};

export function createAdvertisersRouter({
  authService,
  billingService,
  membershipService,
  advertiserService,
  config
}: AdvertisersRouterDependencies) {
  const advertisersRouter = Router();

  advertisersRouter.post('/advertisers', async (request, response, next) => {
    try {
      const actor = await requireAuthenticatedActor(request, authService, config);
      const organizationActor = await membershipService.requireOrganizationActor(actor);
      await requireOrganizationWriteEntitlement(organizationActor, billingService);
      checkImportOrganization(organizationActor, request.body);
      const body = parseBody(createAdvertiserSchema, request.body);
      await validateProfile(organizationActor, membershipService, body.profile);
      const result = await advertiserService.createAdvertiser(organizationActor, {
        name: body.name,
        websiteUrl: body.website_url ?? null,
        primaryContactName: body.primary_contact_name ?? null,
        primaryContactEmail: body.primary_contact_email ?? null,
        profile: body.profile,
        billing_contact: body.billing_contact ?? null,
        billing_email: body.billing_email ?? null,
        monthly_budget: body.monthly_budget ?? null,
        notes: body.notes ?? null
      });

      response.set('Cache-Control','no-store').status(201).json(request.query.include_postback_key==='true'?result:{advertiser:result.advertiser});
    } catch (error) {
      next(error);
    }
  });

  advertisersRouter.get('/advertisers', async (request, response, next) => {
    try {
      const actor = await requireAuthenticatedActor(request, authService, config);
      const organizationActor = await membershipService.requireOrganizationActor(actor);
      const query = parseBody(listAdvertisersQuerySchema, request.query);
      const result = await advertiserService.listAdvertisers(organizationActor, query.status);

      response.status(200).json(result);
    } catch (error) {
      next(error);
    }
  });

  advertisersRouter.get('/advertisers/:advertiserId', async (request, response, next) => {
    try {
      const actor = await requireAuthenticatedActor(request, authService, config);
      const organizationActor = await membershipService.requireOrganizationActor(actor);
      const result = await advertiserService.getAdvertiser(
        organizationActor,
        request.params.advertiserId
      );

      response.status(200).json(result);
    } catch (error) {
      next(error);
    }
  });

  advertisersRouter.patch('/advertisers/:advertiserId', async (request, response, next) => {
    try {
      const actor = await requireAuthenticatedActor(request, authService, config);
      const organizationActor = await membershipService.requireOrganizationActor(actor);
      await requireOrganizationWriteEntitlement(organizationActor, billingService);
      const body = parseBody(updateAdvertiserSchema, request.body);
      await validateProfile(organizationActor, membershipService, body.profile);
      const result = await advertiserService.updateAdvertiser(organizationActor, request.params.advertiserId, {
        name: body.name,
        websiteUrl: body.website_url,
        primaryContactName: body.primary_contact_name,
        primaryContactEmail: body.primary_contact_email,
        profile: body.profile,
        billing_contact: body.billing_contact,
        billing_email: body.billing_email,
        monthly_budget: body.monthly_budget,
        notes: body.notes
      });

      response.status(200).json(result);
    } catch (error) {
      next(error);
    }
  });

  advertisersRouter.post('/advertisers/:advertiserId/archive', async (request, response, next) => {
    try {
      const actor = await requireAuthenticatedActor(request, authService, config);
      const organizationActor = await membershipService.requireOrganizationActor(actor);
      await requireOrganizationWriteEntitlement(organizationActor, billingService);
      const result = await advertiserService.archiveAdvertiser(
        organizationActor,
        request.params.advertiserId
      );

      response.status(200).json(result);
    } catch (error) {
      next(error);
    }
  });

  advertisersRouter.post('/advertisers/:advertiserId/restore', async (request, response, next) => {
    try {
      const actor = await requireAuthenticatedActor(request, authService, config);
      const organizationActor = await membershipService.requireOrganizationActor(actor);
      await requireOrganizationWriteEntitlement(organizationActor, billingService);
      const result = await advertiserService.restoreAdvertiser(
        organizationActor,
        request.params.advertiserId
      );

      response.status(200).json(result);
    } catch (error) {
      next(error);
    }
  });

  return advertisersRouter;
}
