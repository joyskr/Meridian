import assert from 'node:assert/strict';
import request from 'supertest';
import { hashOpaqueToken } from '../../apps/api/dist/platform/security/token.js';
import { createAuthTestContext } from '../helpers/auth-test-context.mjs';

const context = await createAuthTestContext();

try {
  const signUpResponse = await request(context.app).post('/auth/signup').send({
    email: 'verification-integration@example.com',
    password: 'Password123!'
  });

  assert.equal(signUpResponse.status, 201);
  assert.equal(signUpResponse.body.user.email, 'verification-integration@example.com');
  assert.equal(signUpResponse.body.challenge.purpose, 'email_verification');

  const verificationLink = signUpResponse.headers['x-debug-verification-link'];
  assert.equal(typeof verificationLink, 'string');

  const verificationToken = new URL(verificationLink).searchParams.get('token');
  assert.equal(typeof verificationToken, 'string');

  const verifyResponse = await request(context.app).post('/auth/verify-email').send({
    token: verificationToken
  });

  assert.equal(verifyResponse.status, 200);
  assert.equal(verifyResponse.body.user.email_verified, true);

  const replayResponse = await request(context.app).post('/auth/verify-email').send({
    token: verificationToken
  });

  assert.equal(replayResponse.status, 401);
  assert.equal(replayResponse.body.error.code, 'invalid_or_expired_token');

  const invalidTokenResponse = await request(context.app).post('/auth/verify-email').send({
    token: 'invalid-verification-token'
  });

  assert.equal(invalidTokenResponse.status, 401);
  assert.equal(invalidTokenResponse.body.error.code, 'invalid_or_expired_token');

  const expiredSignUpResponse = await request(context.app).post('/auth/signup').send({
    email: 'expired-verification@example.com',
    password: 'Password123!'
  });

  const expiredToken = new URL(
    expiredSignUpResponse.headers['x-debug-verification-link']
  ).searchParams.get('token');
  const expiredTokenHash = hashOpaqueToken(expiredToken, context.runtime.config.sessionSecret);

  await context.pool.query(
    `UPDATE auth_challenge_tokens
     SET expires_at = NOW() - INTERVAL '1 minute'
     WHERE token_hash = $1`,
    [expiredTokenHash]
  );

  const expiredResponse = await request(context.app).post('/auth/verify-email').send({
    token: expiredToken
  });

  assert.equal(expiredResponse.status, 401);
  assert.equal(expiredResponse.body.error.code, 'invalid_or_expired_token');

  console.log('email verification integration checks passed');
} finally {
  await context.close();
}
