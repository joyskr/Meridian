import assert from 'node:assert/strict';
import { AppError } from '../../apps/api/dist/platform/http/shared-error.js';
import { hashOpaqueToken } from '../../apps/api/dist/platform/security/token.js';
import { createAuthTestContext } from '../helpers/auth-test-context.mjs';

const context = await createAuthTestContext();

try {
  const signUp = await context.runtime.authService.signUp('reset-unit@example.com', 'Password123!');
  await context.runtime.authService.verifyEmail(signUp.rawChallengeToken);

  const resetRequest = await context.runtime.authService.requestPasswordReset(
    'reset-unit@example.com'
  );

  assert.equal(resetRequest.accepted, true);
  assert.equal(typeof resetRequest.rawChallengeToken, 'string');
  assert.equal(typeof resetRequest.resetLink, 'string');
  assert.equal(new URL(resetRequest.resetLink).pathname, '/reset-password');
  assert.equal(
    new URL(resetRequest.resetLink).searchParams.get('token'),
    resetRequest.rawChallengeToken
  );
  assert.ok(new Date(resetRequest.challenge.expires_at).getTime() > Date.now());

  const firstReset = await context.runtime.authService.resetPassword(
    resetRequest.rawChallengeToken,
    'Replacement123!'
  );
  assert.equal(firstReset.user.email, 'reset-unit@example.com');

  await assert.rejects(
    () => context.runtime.authService.resetPassword(resetRequest.rawChallengeToken, 'Again123!'),
    (error) => error instanceof AppError && error.code === 'invalid_or_expired_token'
  );

  const expiredResetRequest = await context.runtime.authService.requestPasswordReset(
    'reset-unit@example.com'
  );
  const expiredTokenHash = hashOpaqueToken(
    expiredResetRequest.rawChallengeToken,
    context.runtime.config.sessionSecret
  );

  await context.pool.query(
    `UPDATE auth_challenge_tokens
     SET expires_at = NOW() - INTERVAL '1 minute'
     WHERE token_hash = $1`,
    [expiredTokenHash]
  );

  await assert.rejects(
    () =>
      context.runtime.authService.resetPassword(
        expiredResetRequest.rawChallengeToken,
        'Expired123!'
      ),
    (error) => error instanceof AppError && error.code === 'invalid_or_expired_token'
  );

  console.log('password reset service checks passed');
} finally {
  await context.close();
}
