import assert from 'node:assert/strict';
import request from 'supertest';
import { createAuthTestContext } from '../helpers/auth-test-context.mjs';
import { createBrowserAgent } from '../helpers/membership-scenarios.mjs';

const context = await createAuthTestContext();

try {
  const signUpResponse = await request(context.app).post('/auth/signup').send({
    email: 'e2e-owner@example.com',
    password: 'Password123!'
  });

  assert.equal(signUpResponse.status, 201);
  const verificationToken = new URL(
    signUpResponse.headers['x-debug-verification-link']
  ).searchParams.get('token');

  const verifyResponse = await request(context.app).post('/auth/verify-email').send({
    token: verificationToken
  });
  assert.equal(verifyResponse.status, 200);

  const agent = createBrowserAgent(context);
  const loginResponse = await agent.post('/auth/login').send({
    email: 'e2e-owner@example.com',
    password: 'Password123!'
  });
  assert.equal(loginResponse.status, 200);

  const createOrganizationResponse = await agent.post('/organizations').send({
    name: 'E2E Agency'
  });
  assert.equal(createOrganizationResponse.status, 201);

  const billingSubscriptionResponse = await agent.get('/billing/subscription');
  assert.equal(billingSubscriptionResponse.status, 200);
  assert.equal(
    billingSubscriptionResponse.body.subscription.organization_id,
    createOrganizationResponse.body.organization.id
  );
  assert.equal(billingSubscriptionResponse.body.subscription.plan.id, 'pln_agency_starter');
  assert.equal(billingSubscriptionResponse.body.subscription.status, 'trialing');
  assert.ok(billingSubscriptionResponse.body.subscription.trial_starts_at);
  assert.ok(billingSubscriptionResponse.body.subscription.trial_ends_at);

  const listOrganizationsResponse = await agent.get('/organizations');
  assert.equal(listOrganizationsResponse.status, 200);
  assert.equal(listOrganizationsResponse.body.organizations.length, 1);

  const currentOrganizationResponse = await agent.get('/organizations/current');
  assert.equal(currentOrganizationResponse.status, 200);
  assert.equal(
    currentOrganizationResponse.body.organization.id,
    createOrganizationResponse.body.organization.id
  );
  assert.equal(currentOrganizationResponse.body.membership.role, 'owner');

  const sessionResponse = await agent.get('/auth/session');
  assert.equal(sessionResponse.status, 200);
  assert.equal(sessionResponse.body.user.email, 'e2e-owner@example.com');

  console.log('organization onboarding e2e checks passed');
} finally {
  await context.close();
}
