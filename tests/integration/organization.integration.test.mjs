import assert from 'node:assert/strict';
import request from 'supertest';
import { createAuthTestContext } from '../helpers/auth-test-context.mjs';
import { createBrowserAgent } from '../helpers/membership-scenarios.mjs';

const context = await createAuthTestContext();

try {
  const signUpResponse = await request(context.app).post('/auth/signup').send({
    email: 'org-owner@example.com',
    password: 'Password123!'
  });

  const verificationToken = new URL(
    signUpResponse.headers['x-debug-verification-link']
  ).searchParams.get('token');
  await request(context.app).post('/auth/verify-email').send({
    token: verificationToken
  });

  const agent = createBrowserAgent(context);
  await agent.post('/auth/login').send({
    email: 'org-owner@example.com',
    password: 'Password123!'
  });

  const emptyCurrentResponse = await agent.get('/organizations/current');
  assert.equal(emptyCurrentResponse.status, 200);
  assert.equal(emptyCurrentResponse.body.organization, null);
  assert.equal(emptyCurrentResponse.body.membership, null);

  const createResponse = await agent.post('/organizations').send({
    name: 'Meridian One'
  });

  assert.equal(createResponse.status, 201);
  assert.equal(createResponse.body.organization.name, 'Meridian One');
  assert.equal(createResponse.body.membership.role, 'owner');

  const billingResponse = await agent.get('/billing/subscription');
  assert.equal(billingResponse.status, 200);
  assert.equal(billingResponse.body.subscription.organization_id, createResponse.body.organization.id);
  assert.equal(billingResponse.body.subscription.plan.id, 'pln_agency_starter');
  assert.equal(billingResponse.body.subscription.status, 'trialing');
  assert.ok(billingResponse.body.subscription.trial_starts_at);
  assert.ok(billingResponse.body.subscription.trial_ends_at);

  const listResponse = await agent.get('/organizations');
  assert.equal(listResponse.status, 200);
  assert.equal(listResponse.body.organizations.length, 1);
  assert.equal(listResponse.body.organizations[0].current, true);

  const currentResponse = await agent.get('/organizations/current');
  assert.equal(currentResponse.status, 200);
  assert.equal(currentResponse.body.organization.id, createResponse.body.organization.id);

  const secondResponse = await agent.post('/organizations').send({
    name: 'Meridian Two'
  });

  assert.equal(secondResponse.status, 201);

  const selectResponse = await agent.post('/organizations/select-active').send({
    organization_id: createResponse.body.organization.id
  });

  assert.equal(selectResponse.status, 200);
  assert.equal(selectResponse.body.organization.id, createResponse.body.organization.id);

  const forbiddenResponse = await agent.post('/organizations/select-active').send({
    organization_id: 'org_missing'
  });

  assert.equal(forbiddenResponse.status, 403);
  assert.equal(forbiddenResponse.body.error.code, 'organization_not_accessible');

  console.log('organization integration checks passed');
} finally {
  await context.close();
}
