import type { BillingService } from '../../modules/billing/billing-service.js';
import type { OrganizationActor } from '../../modules/memberships/membership-types.js';

export async function requireOrganizationWriteEntitlement(
  actor: OrganizationActor,
  billingService: BillingService
) {
  await billingService.requireOrganizationWriteAccess(actor);
}
