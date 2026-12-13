import assert from 'node:assert/strict';
import request from 'supertest';
import { createAuthTestContext } from '../helpers/auth-test-context.mjs';

const settings = {
  NODE_ENV: 'production',
  APP_ENV: 'staging',
  WEB_ORIGIN: 'https://web.example.test',
  ENABLE_DEBUG_EMAIL_LINKS: 'true',
  DEBUG_EMAIL_ALLOWLIST: ' Tester@example.test, admin@example.test',
  PLATFORM_ADMIN_EMAILS: 'admin@example.test',
};
const email = 'tester@example.test';
const password = 'Password123!';
for (const overrides of [
  { APP_ENV: 'production' },
  { ENABLE_DEBUG_EMAIL_LINKS: 'false' },
  {},
]) {
  const context = await createAuthTestContext({ ...settings, ...overrides });
  try {
    const post = (path, body) =>
      request(context.app)
        .post(path)
        .set('Origin', settings.WEB_ORIGIN)
        .send(body);
    const signup = (email) =>
      post('/auth/signup', { email, password }).expect(201);
    const response = await signup(email);
    assert.equal(response.headers['x-debug-auth-token'], undefined);
    if (Object.keys(overrides).length) {
      assert.equal(response.body.debugVerificationLink, undefined);
      continue;
    }
    assert.equal(response.headers['cache-control'], 'no-store');
    const link = new URL(response.body.debugVerificationLink);
    assert.equal(
      link.origin + link.pathname,
      settings.WEB_ORIGIN + '/verify-email'
    );
    const token = link.searchParams.get('token');
    assert.ok(token);
    await post('/auth/login', { email, password }).expect(403);
    await post('/auth/verify-email', { token }).expect(200);
    await post('/auth/login', { email, password }).expect(200);
    const reset = await post('/auth/password-reset/request', { email }).expect(
      202
    );
    assert.equal(reset.headers['x-debug-password-reset-link'], undefined);
    assert.equal(reset.body.debugVerificationLink, undefined);
    for (const other of ['admin@example.test', 'other@example.test']) {
      assert.equal((await signup(other)).body.debugVerificationLink, undefined);
    }
  } finally {
    await context.close();
  }
}
console.log('Staging signup verification checks passed');
