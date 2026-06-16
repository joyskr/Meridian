import assert from 'node:assert/strict';
import request from 'supertest';
import { createAuthTestContext } from '../helpers/auth-test-context.mjs';
import { createBrowserAgent, createVerifiedUser } from '../helpers/membership-scenarios.mjs';

const context = await createAuthTestContext({
  AUTH_RATE_LIMIT_MAX: 50,
  LOGIN_THROTTLE_MAX_FAILURES: 1,
  PUBLIC_INGEST_RATE_LIMIT_MAX: 1
});

try {
  await createVerifiedUser(context, 'security-contract@example.com');
  await createVerifiedUser(context, 'security-contract-browser@example.com');

  const firstFailedLogin = await request(context.app).post('/auth/login').send({
    email: 'security-contract@example.com',
    password: 'WrongPassword123!'
  });
  assert.equal(firstFailedLogin.status, 401);

  const throttledLogin = await request(context.app).post('/auth/login').send({
    email: 'security-contract@example.com',
    password: 'WrongPassword123!'
  });
  assert.equal(throttledLogin.status, 429);
  assert.deepEqual(Object.keys(throttledLogin.body.error).sort(), [
    'category',
    'code',
    'details',
    'message',
    'request_id'
  ]);
  assert.equal(throttledLogin.body.error.category, 'rate_limit');

  const browserAgent = createBrowserAgent(context);
  const loginResponse = await browserAgent.post('/auth/login').send({
    email: 'security-contract-browser@example.com',
    password: 'Password123!'
  });
  assert.equal(loginResponse.status, 200);

  const csrfDenied = await browserAgent
    .post('/organizations')
    .set('Origin', 'https://evil.example')
    .send({
      name: 'Blocked Contract Organization'
    });
  assert.equal(csrfDenied.status, 403);
  assert.deepEqual(Object.keys(csrfDenied.body.error).sort(), [
    'category',
    'code',
    'details',
    'message',
    'request_id'
  ]);

  console.log('security contract checks passed');
} finally {
  await context.close();
}
