import assert from 'node:assert/strict';
import request from 'supertest';
import { createAuthTestContext } from '../helpers/auth-test-context.mjs';
import { createOrganization, createVerifiedUser, loginAgent } from '../helpers/membership-scenarios.mjs';
import { createTrackedConversionFixture } from '../helpers/conversion-scenarios.mjs';

const context = await createAuthTestContext();

try {
  await createVerifiedUser(context, 'owner-security-hardening@example.com');
  const { agent } = await loginAgent(context, 'owner-security-hardening@example.com');
  await createOrganization(agent, 'Security Hardening Agency');

  const csrfBypassAttempt = await agent
    .post('/advertisers')
    .set('Origin', 'https://evil.example')
    .send({
      name: 'Blocked CSRF Advertiser'
    });
  assert.equal(csrfBypassAttempt.status, 403);
  assert.equal(csrfBypassAttempt.body.error.code, 'csrf_validation_failed');

  const safeReadWithUnexpectedOrigin = await agent
    .get('/organizations')
    .set('Origin', 'https://evil.example');
  assert.equal(safeReadWithUnexpectedOrigin.status, 200);

  const fixture = await createTrackedConversionFixture(context, agent, {
    advertiserName: 'Security Hardening Advertiser',
    publisherName: 'Security Hardening Publisher',
    offerName: 'Security Hardening Offer'
  });

  const publicIngestExempt = await request(context.app).post('/conversions/ingest').set('X-API-Key',fixture.key).send({
    advertiser_id: fixture.advertiser.id,
    event_type: 'sale',
    external_event_id: 'sec-hardening-evt-001',
    click_id: fixture.click.id
  });
  assert.equal(publicIngestExempt.status, 202);

  const logoutProtection = await agent
    .post('/auth/logout')
    .set('Origin', 'https://evil.example');
  assert.equal(logoutProtection.status, 403);
  assert.equal(logoutProtection.body.error.code, 'csrf_validation_failed');

  const validLogout = await agent.post('/auth/logout');
  assert.equal(validLogout.status, 204);

  console.log('security hardening security checks passed');
} finally {
  await context.close();
}
