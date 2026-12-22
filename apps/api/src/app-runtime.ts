import {FraudAnalytics} from './modules/fraud/analytics.js';
import {Verification} from './modules/verification/verification.js';
import {FraudManagement} from './modules/fraud/management.js';
import {ConversionOperations} from './modules/conversions/operations.js';
import {CampaignManagement} from './modules/campaigns/management.js';
import {PublisherPortal} from './modules/publishers/portal.js';
import type { Pool } from 'pg';
import { readRuntimeConfig, type RuntimeConfig } from './platform/config/env.js';
import { createDatabase } from './platform/database/database.js';
import { createPool } from './platform/database/create-pool.js';
import { runMigrations } from './platform/database/migrate.js';
import { createEmailService } from './platform/email/email-service.js';
import { AuthRepository } from './modules/auth/auth-repository.js';
import { AuthService } from './modules/auth/auth-service.js';
import { AdvertiserRepository } from './modules/advertisers/advertiser-repository.js';
import { AdvertiserService } from './modules/advertisers/advertiser-service.js';
import { AuditRepository } from './modules/audits/audit-repository.js';
import { AuditService } from './modules/audits/audit-service.js';
import { BillingRepository } from './modules/billing/billing-repository.js';
import { BillingService } from './modules/billing/billing-service.js';
import { ConversionRepository } from './modules/conversions/conversion-repository.js';
import { ConversionService } from './modules/conversions/conversion-service.js';
import { InternalRepository } from './modules/internal/internal-repository.js';
import { InternalService } from './modules/internal/internal-service.js';
import { MembershipRepository } from './modules/memberships/membership-repository.js';
import { MembershipService } from './modules/memberships/membership-service.js';
import { OfferAssignmentRepository } from './modules/offer-assignments/offer-assignment-repository.js';
import { OfferAssignmentService } from './modules/offer-assignments/offer-assignment-service.js';
import { OfferRepository } from './modules/offers/offer-repository.js';
import { OfferService } from './modules/offers/offer-service.js';
import { OrganizationRepository } from './modules/organizations/organization-repository.js';
import { OrganizationService } from './modules/organizations/organization-service.js';
import { PublisherRepository } from './modules/publishers/publisher-repository.js';
import { PublisherService } from './modules/publishers/publisher-service.js';
import { PayoutRepository } from './modules/payouts/payout-repository.js';
import { PayoutService } from './modules/payouts/payout-service.js';
import { ReportRepository } from './modules/reports/report-repository.js';
import { ReportService } from './modules/reports/report-service.js';
import { TrackingRepository } from './modules/tracking/tracking-repository.js';
import { TrackingService } from './modules/tracking/tracking-service.js';

import {TrafficReview} from './modules/tracking/traffic-review.js';
import {Integrations} from './modules/tracking/integrations.js';
export type AppRuntime = {
  fraudAnalytics:FraudAnalytics;
  verification:Verification;
  fraud:FraudManagement;
  campaigns:CampaignManagement;
  conversionOperations:ConversionOperations;
  portal:PublisherPortal;
  trafficReview:TrafficReview;
  integrations:Integrations;
  authService: AuthService;
  advertiserService: AdvertiserService;
  auditService: AuditService;
  billingService: BillingService;
  conversionService: ConversionService;
  internalService: InternalService;
  membershipService: MembershipService;
  offerAssignmentService: OfferAssignmentService;
  offerService: OfferService;
  organizationService: OrganizationService;
  payoutService: PayoutService;
  publisherService: PublisherService;
  reportService: ReportService;
  trackingService: TrackingService;
  config: RuntimeConfig;
  close(): Promise<void>;
};

export async function createRuntime(options: {
  pool?: Pool;
  configOverrides?: Partial<Record<string, unknown>>;
  skipMigrations?: boolean;
} = {}) {
  const config = readRuntimeConfig(options.configOverrides);
  const pool = options.pool ?? createPool(config);
  const database = createDatabase(pool);

  if (!options.skipMigrations) {
    await runMigrations(database);
  }

  const authRepository = new AuthRepository(database);
  const emailService = createEmailService(config);
  const authService = new AuthService(authRepository, config, emailService);
  const advertiserRepository = new AdvertiserRepository(database);
  const advertiserService = new AdvertiserService(advertiserRepository);
  const auditRepository = new AuditRepository(database);
  const auditService = new AuditService(auditRepository);
  const billingRepository = new BillingRepository(database);
  const billingService = new BillingService(billingRepository, config);
  const conversionRepository = new ConversionRepository(database);
  const conversionService = new ConversionService(conversionRepository);
  const internalRepository = new InternalRepository(database);
  const internalService = new InternalService(internalRepository, config);
  const membershipRepository = new MembershipRepository(database);
  const membershipService = new MembershipService(membershipRepository, config);
  const offerAssignmentRepository = new OfferAssignmentRepository(database);
  const offerAssignmentService = new OfferAssignmentService(offerAssignmentRepository);
  const offerRepository = new OfferRepository(database);
  const offerService = new OfferService(offerRepository);
  const organizationRepository = new OrganizationRepository(database);
  const organizationService = new OrganizationService(organizationRepository);
  const payoutRepository = new PayoutRepository(database);
  const payoutService = new PayoutService(payoutRepository);
  const publisherRepository = new PublisherRepository(database);
  const publisherService = new PublisherService(publisherRepository);
  const reportRepository = new ReportRepository(database);
  const reportService = new ReportService(reportRepository);
  const trackingRepository = new TrackingRepository(database);
  const trackingService = new TrackingService(trackingRepository, config);

  return {
    fraudAnalytics:new FraudAnalytics(database),
    verification:new Verification(database),
    fraud:new FraudManagement(database,config),
    conversionOperations:new ConversionOperations(database),
    campaigns:new CampaignManagement(database),
    authService,
    advertiserService,
    auditService,
    billingService,
    conversionService,
    internalService,
    membershipService,
    offerAssignmentService,
    offerService,
    organizationService,
    payoutService,
    publisherService,
    reportService,
    portal:new PublisherPortal(database,config,billingService),
    trafficReview:new TrafficReview(database),
    integrations:new Integrations(database,config),
    trackingService,
    config,
    async close() {
      await database.close();
    }
  } satisfies AppRuntime;
}
