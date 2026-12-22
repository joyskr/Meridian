import {createVerificationRouter} from '../../routes/verification.js';
import {createFraudRouter} from '../../routes/fraud.js';
import {createConversionManagementRouter} from '../../routes/conversion-management.js';
import {createCampaignRouter} from '../../routes/campaigns.js';
import {createPublisherPortalRouter} from '../../routes/publisher-portal.js';
import {rawBodies} from '../../modules/tracking/postbacks.js';
import express from 'express';
import type { AppRuntime } from '../../app-runtime.js';
import { createAdvertisersRouter } from '../../routes/advertisers.js';
import { createAuditsRouter } from '../../routes/audits.js';
import { createAuthRouter } from '../../routes/auth.js';
import { createBillingRouter } from '../../routes/billing.js';
import { createConversionsRouter } from '../../routes/conversions.js';
import { createInternalRouter } from '../../routes/internal.js';
import { createMembershipsRouter } from '../../routes/memberships.js';
import { createOfferAssignmentsRouter } from '../../routes/offer-assignments.js';
import { createOffersRouter } from '../../routes/offers.js';
import { createOrganizationsRouter } from '../../routes/organizations.js';
import { createPayoutAdjustmentsRouter } from '../../routes/payout-adjustments.js';
import { createPayoutsRouter } from '../../routes/payouts.js';
import { createPublishersRouter } from '../../routes/publishers.js';
import { createReportsRouter } from '../../routes/reports.js';
import { createTrackingRouter } from '../../routes/tracking.js';
import { createCorsMiddleware } from './cors.js';
import { healthRouter } from '../../routes/health.js';
import { notFoundHandler } from './not-found.js';
import { requestContextMiddleware } from './request-context.js';
import { errorHandler } from './error-handler.js';
import { createSecurityMiddleware } from './security-middleware.js';

export function createApp(
  runtime: Pick<
    AppRuntime,
    | 'authService'
    | 'advertiserService'
    | 'auditService'
    | 'billingService'
    | 'conversionService'
    | 'internalService'
    | 'membershipService'
    | 'offerAssignmentService'
    | 'offerService'
    | 'organizationService'
    | 'payoutService'
    | 'publisherService'
    | 'reportService'
    | 'trackingService'
    | 'portal'
    | 'trafficReview'
    | 'integrations'
    | 'config'
    | 'verification'
    | 'fraudAnalytics'
    | 'fraud'
    | 'campaigns'
    | 'conversionOperations'
  >
) {
  const app = express();

  app.disable('x-powered-by');
  app.use(createCorsMiddleware(runtime.config));
  if(runtime.config.trustedProxies?.length)app.set('trust proxy',runtime.config.trustedProxies);
  app.use(express.json({verify(req,_res,buf){rawBodies.set(req,buf)}}));
  app.use(requestContextMiddleware);
  app.use(createSecurityMiddleware(runtime.config));
  app.use(healthRouter);
  app.use(createAuthRouter(runtime));
  app.use(createAdvertisersRouter(runtime));
  app.use(createAuditsRouter(runtime));
  app.use(createBillingRouter(runtime));
  app.use(createConversionsRouter(runtime));
  app.use(createCampaignRouter(runtime));
  app.use(createFraudRouter(runtime));
  app.use(createVerificationRouter(runtime));
  app.use(createConversionManagementRouter(runtime));
  app.use(createInternalRouter(runtime));
  app.use(createOrganizationsRouter(runtime));
  app.use(createMembershipsRouter(runtime));
  app.use(createOfferAssignmentsRouter(runtime));
  app.use(createOffersRouter(runtime));
  app.use(createPublisherPortalRouter(runtime));
  app.use(createPublishersRouter(runtime));
  app.use(createPayoutsRouter(runtime));
  app.use(createPayoutAdjustmentsRouter(runtime));
  app.use(createReportsRouter(runtime));
  app.use(createTrackingRouter(runtime));
  app.use(notFoundHandler);
  app.use(errorHandler);

  return app;
}
