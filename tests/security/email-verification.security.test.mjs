import assert from 'node:assert/strict';
import request from 'supertest';
import { createAuthTestContext } from '../helpers/auth-test-context.mjs';

const context = await createAuthTestContext();

try {
  const signUpResponse = await request(context.app).post('/auth/signup').send({
    email: 'verification-security@example.com',
    password: 'Password123!'
  });

  const verificationToken = new URL(
    signUpResponse.headers['x-debug-verification-link']
  ).searchParams.get('token');

  const [firstVerify, secondVerify] = await Promise.all([
    request(context.app).post('/auth/verify-email').send({ token: verificationToken }),
    request(context.app).post('/auth/verify-email').send({ token: verificationToken })
  ]);

  const responses = [firstVerify, secondVerify];
  const successCount = responses.filter((response) => response.status === 200).length;
  const failureCount = responses.filter((response) => response.status === 401).length;

  assert.equal(successCount, 1);
  assert.equal(failureCount, 1);
  assert.equal(
    responses.every((response) => response.body.error?.code === 'invalid_or_expired_token' || response.body.user?.email_verified === true),
    true
  );

  console.log('email verification security checks passed');
} finally {
  await context.close();
}
