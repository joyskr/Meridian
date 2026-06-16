import { addOrganizationMember, createOrganization, createVerifiedUser, loginAgent } from './membership-scenarios.mjs';
import { createReportingFixture } from './report-scenarios.mjs';

export async function createInternalFixture(context) {
  await createVerifiedUser(context, 'internal-owner-a@example.com');
  const { agent: ownerAgentA, rawSessionToken: ownerRawSessionTokenA } = await loginAgent(
    context,
    'internal-owner-a@example.com'
  );
  const organizationA = await createOrganization(ownerAgentA, 'Internal Fixture Organization A');
  const reportingFixture = await createReportingFixture(context, ownerAgentA);
  const billingResponse = await ownerAgentA.get('/billing/subscription');

  if (billingResponse.status !== 200) {
    throw new Error(`Expected billing subscription for internal fixture, got ${billingResponse.status}`);
  }

  const managedUser = await addOrganizationMember(context, {
    organizationId: organizationA.organization.id,
    email: 'internal-manager-a@example.com',
    role: 'manager'
  });

  await createVerifiedUser(context, 'internal-owner-b@example.com');
  const { agent: ownerAgentB } = await loginAgent(context, 'internal-owner-b@example.com');
  const organizationB = await createOrganization(ownerAgentB, 'Internal Fixture Organization B');

  await createVerifiedUser(context, 'platform-admin-internal@example.com');
  const { agent: platformAdminAgent, rawSessionToken: platformAdminRawSessionToken } = await loginAgent(
    context,
    'platform-admin-internal@example.com'
  );

  return {
    ownerAgentA,
    ownerRawSessionTokenA,
    ownerAgentB,
    platformAdminAgent,
    platformAdminRawSessionToken,
    organizationA: organizationA.organization,
    organizationB: organizationB.organization,
    membershipId: managedUser.membershipId,
    managedUserId: managedUser.userId,
    reportingFixture,
    subscriptionId: billingResponse.body.subscription.id,
    payoutId: reportingFixture.payoutByConversionId[reportingFixture.conversions.finalizedA.id],
    payoutBatchId: reportingFixture.batchId
  };
}
