import type { OrganizationActor } from '../memberships/membership-types.js';
import { BillingEntitlementService } from './billing-entitlement-service.js';

export class BillingUsageService {
  constructor(private readonly entitlementService: BillingEntitlementService) {}

  async getUsage(actor: OrganizationActor, now = new Date()) {
    const { entitlements } = await this.entitlementService.getEntitlements(actor, now);

    return {
      usage: {
        organization_id: actor.organizationId,
        subscription_id: entitlements.subscription_id,
        plan_id: entitlements.plan?.id ?? null,
        metered_billing_enabled: false as const,
        measured_at: now.toISOString(),
        items: []
      }
    };
  }
}
