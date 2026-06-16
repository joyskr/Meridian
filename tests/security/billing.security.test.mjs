import assert from 'node:assert/strict';
import { createAuthTestContext } from '../helpers/auth-test-context.mjs';
import {
  addOrganizationMember,
  createOrganization,
  createVerifiedUser,
  loginAgent
} from '../helpers/membership-scenarios.mjs';

const context = await createAuthTestContext({
  PLATFORM_ADMIN_EMAILS: 'platform-owner-billing-security@example.com'
});

try {
  await createVerifiedUser(context, 'owner-billing-security@example.com');
  const { agent: ownerAgent } = await loginAgent(context, 'owner-billing-security@example.com');
  const organizationA = await createOrganization(ownerAgent, 'Billing Security Agency A');

  await addOrganizationMember(context, {
    organizationId: organizationA.organization.id,
    email: 'admin-billing-security@example.com',
    role: 'admin'
  });
  await addOrganizationMember(context, {
    organizationId: organizationA.organization.id,
    email: 'manager-billing-security@example.com',
    role: 'manager'
  });
  await addOrganizationMember(context, {
    organizationId: organizationA.organization.id,
    email: 'analyst-billing-security@example.com',
    role: 'analyst'
  });
  await addOrganizationMember(context, {
    organizationId: organizationA.organization.id,
    email: 'viewer-billing-security@example.com',
    role: 'viewer'
  });

  const { agent: adminAgent } = await loginAgent(context, 'admin-billing-security@example.com');
  await adminAgent.post('/organizations/select-active').send({
    organization_id: organizationA.organization.id
  });
  const adminRead = await adminAgent.get('/billing/plans');
  assert.equal(adminRead.status, 200);

  const managerAgent = (await loginAgent(context, 'manager-billing-security@example.com')).agent;
  await managerAgent.post('/organizations/select-active').send({
    organization_id: organizationA.organization.id
  });
  const managerRead = await managerAgent.get('/billing/subscription');
  assert.equal(managerRead.status, 403);
  assert.equal(managerRead.body.error.code, 'billing_read_forbidden');

  const analystAgent = (await loginAgent(context, 'analyst-billing-security@example.com')).agent;
  await analystAgent.post('/organizations/select-active').send({
    organization_id: organizationA.organization.id
  });
  const analystRead = await analystAgent.get('/billing/entitlements');
  assert.equal(analystRead.status, 403);
  assert.equal(analystRead.body.error.code, 'billing_read_forbidden');

  const viewerAgent = (await loginAgent(context, 'viewer-billing-security@example.com')).agent;
  await viewerAgent.post('/organizations/select-active').send({
    organization_id: organizationA.organization.id
  });
  const viewerRead = await viewerAgent.get('/billing/usage');
  assert.equal(viewerRead.status, 403);
  assert.equal(viewerRead.body.error.code, 'billing_read_forbidden');

  const ownerPatchDenied = await ownerAgent.patch('/billing/subscription').send({
    status: 'cancelled',
    current_period_ends_at: '2099-06-01T00:00:00Z'
  });
  assert.equal(ownerPatchDenied.status, 403);
  assert.equal(ownerPatchDenied.body.error.code, 'billing_mutation_forbidden');

  await createVerifiedUser(context, 'platform-owner-billing-security@example.com');
  const { agent: platformOwnerAgent } = await loginAgent(
    context,
    'platform-owner-billing-security@example.com'
  );
  await createOrganization(platformOwnerAgent, 'Billing Security Agency B');

  const platformPatch = await platformOwnerAgent.patch('/billing/subscription').send({
    status: 'trialing',
    trial_starts_at: '2099-07-01T00:00:00Z',
    trial_ends_at: '2099-07-31T00:00:00Z'
  });
  assert.equal(platformPatch.status, 200);

  const ownerWrite = await ownerAgent.post('/advertisers').send({
    name: 'Billing Security Advertiser A'
  });
  assert.equal(ownerWrite.status, 201);

  const platformTrialingWrite = await platformOwnerAgent.post('/advertisers').send({
    name: 'Billing Security Advertiser B'
  });
  assert.equal(platformTrialingWrite.status, 201);

  const platformSuspend = await platformOwnerAgent.patch('/billing/subscription').send({
    status: 'suspended'
  });
  assert.equal(platformSuspend.status, 200);

  const platformDeniedWrite = await platformOwnerAgent.post('/advertisers').send({
    name: 'Billing Security Advertiser B Blocked'
  });
  assert.equal(platformDeniedWrite.status, 403);
  assert.equal(platformDeniedWrite.body.error.code, 'billing_subscription_suspended');

  const ownerSubscription = await ownerAgent.get('/billing/subscription');
  const platformSubscription = await platformOwnerAgent.get('/billing/subscription');
  assert.equal(ownerSubscription.status, 200);
  assert.equal(platformSubscription.status, 200);
  assert.notEqual(
    ownerSubscription.body.subscription.organization_id,
    platformSubscription.body.subscription.organization_id
  );
  assert.notEqual(ownerSubscription.body.subscription.id, platformSubscription.body.subscription.id);
  assert.equal(ownerSubscription.body.subscription.status, 'trialing');
  assert.equal(platformSubscription.body.subscription.status, 'suspended');

  const ownerAdvertisers = await ownerAgent.get('/advertisers');
  const platformAdvertisers = await platformOwnerAgent.get('/advertisers');
  assert.equal(ownerAdvertisers.status, 200);
  assert.equal(platformAdvertisers.status, 200);
  assert.deepEqual(
    ownerAdvertisers.body.advertisers.map((item) => item.name),
    ['Billing Security Advertiser A']
  );
  assert.deepEqual(
    platformAdvertisers.body.advertisers.map((item) => item.name),
    ['Billing Security Advertiser B']
  );

  console.log('billing security checks passed');
} finally {
  await context.close();
}
