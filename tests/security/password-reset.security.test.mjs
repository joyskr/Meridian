import assert from 'node:assert/strict';
import request from 'supertest';
import { createAuthTestContext } from '../helpers/auth-test-context.mjs';

const context = await createAuthTestContext();

try {
  const signUpResponse = await request(context.app).post('/auth/signup').send({
    email: 'enumeration@example.com',
    password: 'Password123!'
  });
  const verificationToken = new URL(
    signUpResponse.headers['x-debug-verification-link']
  ).searchParams.get('token');

  await request(context.app).post('/auth/verify-email').send({
    token: verificationToken
  });

  const knownEmailRequest = await request(context.app).post('/auth/password-reset/request').send({
    email: 'enumeration@example.com'
  });

  const unknownEmailRequest = await request(context.app).post('/auth/password-reset/request').send({
    email: 'missing-enumeration@example.com'
  });

  assert.equal(knownEmailRequest.status, 202);
  assert.equal(unknownEmailRequest.status, 202);
  assert.deepEqual(knownEmailRequest.body, { accepted: true });
  assert.deepEqual(unknownEmailRequest.body, { accepted: true });

  assert.equal(typeof knownEmailRequest.headers['x-debug-password-reset-link'], 'string');
  assert.equal(unknownEmailRequest.headers['x-debug-password-reset-link'], undefined);

  console.log('password reset security checks passed');
} finally {
  await context.close();
}
