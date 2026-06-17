import assert from 'node:assert/strict';
import request from 'supertest';
import { createAuthTestContext } from '../helpers/auth-test-context.mjs';

const context = await createAuthTestContext();

try {
  const signUpResponse = await request(context.app).post('/auth/signup').send({
    email: 'password-reset@example.com',
    password: 'Password123!'
  });

  const verificationToken = new URL(
    signUpResponse.headers['x-debug-verification-link']
  ).searchParams.get('token');

  await request(context.app).post('/auth/verify-email').send({
    token: verificationToken
  });

  const resetRequestResponse = await request(context.app).post('/auth/password-reset/request').send({
    email: 'password-reset@example.com'
  });

  assert.equal(resetRequestResponse.status, 202);
  assert.deepEqual(resetRequestResponse.body, { accepted: true });
  assert.equal(
    resetRequestResponse.headers['x-debug-password-reset-link'].startsWith(
      'http://localhost:3000/reset-password?token='
    ),
    true
  );

  const resetToken = resetRequestResponse.headers['x-debug-auth-token'];
  assert.equal(typeof resetToken, 'string');

  const resetResponse = await request(context.app).post('/auth/password-reset/reset').send({
    token: resetToken,
    password: 'Replacement123!'
  });

  assert.equal(resetResponse.status, 200);
  assert.equal(resetResponse.body.user.email, 'password-reset@example.com');

  const replayResponse = await request(context.app).post('/auth/password-reset/reset').send({
    token: resetToken,
    password: 'Replacement456!'
  });

  assert.equal(replayResponse.status, 401);
  assert.equal(replayResponse.body.error.code, 'invalid_or_expired_token');

  const invalidTokenResponse = await request(context.app).post('/auth/password-reset/reset').send({
    token: 'invalid-token-value',
    password: 'Replacement789!'
  });

  assert.equal(invalidTokenResponse.status, 401);
  assert.equal(invalidTokenResponse.body.error.code, 'invalid_or_expired_token');

  console.log('password reset integration checks passed');
} finally {
  await context.close();
}
