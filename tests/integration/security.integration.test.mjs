import assert from 'node:assert/strict';
import request from 'supertest';
import { createAuthTestContext } from '../helpers/auth-test-context.mjs';
import { createBrowserAgent, createVerifiedUser } from '../helpers/membership-scenarios.mjs';

const context = await createAuthTestContext({
  PUBLIC_INGEST_RATE_LIMIT_MAX: 1,
  AUTH_RATE_LIMIT_MAX: 50,
  LOGIN_THROTTLE_MAX_FAILURES: 2,
  PASSWORD_RESET_THROTTLE_MAX: 2
});

try {
  await createVerifiedUser(context, 'csrf-integration@example.com');

  const rawAgent = request.agent(context.app);
  const rawLogin = await rawAgent.post('/auth/login').send({
    email: 'csrf-integration@example.com',
    password: 'Password123!'
  });
  assert.equal(rawLogin.status, 200);

  const csrfDenied = await rawAgent.post('/organizations').send({
    name: 'CSRF Denied Agency'
  });
  assert.equal(csrfDenied.status, 403);
  assert.equal(csrfDenied.body.error.code, 'csrf_validation_failed');

  const browserAgent = createBrowserAgent(context);
  const browserLogin = await browserAgent.post('/auth/login').send({
    email: 'csrf-integration@example.com',
    password: 'Password123!'
  });
  assert.equal(browserLogin.status, 200);

  const createdOrganization = await browserAgent.post('/organizations').send({
    name: 'Security Integration Agency'
  });
  assert.equal(createdOrganization.status, 201);

  const advertiser = await browserAgent.post('/advertisers').send({
    name: 'Security Integration Advertiser'
  });
  assert.equal(advertiser.status, 201);

  const publisher = await browserAgent.post('/publishers').send({
    name: 'Security Integration Publisher'
  });
  assert.equal(publisher.status, 201);

  const offer = await browserAgent.post('/offers').send({
    advertiser_id: advertiser.body.advertiser.id,
    name: 'Security Integration Offer',
    description: null,
    tracking_slug: 'security-integration-offer',
    terms: null,
    start_at: null,
    end_at: null,
    daily_cap: null,
    monthly_cap: null,
    overall_cap: null,
    event_definitions: [
      {
        event_code: 'sale',
        event_name: 'Sale',
        advertiser_payout: '10.00'
      }
    ]
  });
  assert.equal(offer.status, 201);

  const activatedOffer = await browserAgent.post(`/offers/${offer.body.offer.id}/activate`);
  assert.equal(activatedOffer.status, 200);

  const assignment = await browserAgent.post('/offer-assignments').send({
    offer_id: offer.body.offer.id,
    publisher_id: publisher.body.publisher.id,
    redirect_url: 'https://publisher.example/security-rate-limit',
    conversion_visibility_percent: 100,
    postback_percent: 100,
    payout_overrides: []
  });
  assert.equal(assignment.status, 201);

  const trackingToken = assignment.body.assignment.tracking_link.tracking_path.split('/').pop();
  assert.ok(trackingToken);

  const firstClick = await request(context.app)
    .get(`/t/${trackingToken}`)
    .set('x-forwarded-for', '198.51.100.10');
  assert.equal(firstClick.status, 302);

  const throttledClick = await request(context.app)
    .get(`/t/${trackingToken}`)
    .set('x-forwarded-for', '198.51.100.10');
  assert.equal(throttledClick.status, 429);
  assert.equal(throttledClick.body.error.code, 'public_rate_limit_exceeded');

  await createVerifiedUser(context, 'login-throttle@example.com');

  const firstFailedLogin = await request(context.app).post('/auth/login').send({
    email: 'login-throttle@example.com',
    password: 'WrongPassword123!'
  });
  assert.equal(firstFailedLogin.status, 401);

  const secondFailedLogin = await request(context.app).post('/auth/login').send({
    email: 'login-throttle@example.com',
    password: 'WrongPassword123!'
  });
  assert.equal(secondFailedLogin.status, 401);

  const throttledLogin = await request(context.app).post('/auth/login').send({
    email: 'login-throttle@example.com',
    password: 'WrongPassword123!'
  });
  assert.equal(throttledLogin.status, 429);
  assert.equal(throttledLogin.body.error.code, 'login_throttled');

  const firstResetRequest = await request(context.app).post('/auth/password-reset/request').send({
    email: 'missing-reset@example.com'
  });
  assert.equal(firstResetRequest.status, 202);

  const secondResetRequest = await request(context.app).post('/auth/password-reset/request').send({
    email: 'missing-reset@example.com'
  });
  assert.equal(secondResetRequest.status, 202);

  const throttledResetRequest = await request(context.app).post('/auth/password-reset/request').send({
    email: 'missing-reset@example.com'
  });
  assert.equal(throttledResetRequest.status, 429);
  assert.equal(throttledResetRequest.body.error.code, 'password_reset_throttled');

  console.log('security integration checks passed');
} finally {
  await context.close();
}
