import assert from 'node:assert/strict';
import { compare } from 'bcryptjs';
import { seedPlatformAdmin } from '../../scripts/create-platform-admin.mjs';
import { createAuthTestContext } from '../helpers/auth-test-context.mjs';

const context = await createAuthTestContext();

try {
  const firstResult = await seedPlatformAdmin(context.pool, {
    email: 'platform-admin@example.com',
    password: 'Password123!'
  });

  assert.equal(firstResult.created, true);
  assert.equal(firstResult.user.email, 'platform-admin@example.com');
  assert.match(firstResult.user.id, /^usr_/);

  const createdUser = await context.pool.query(
    `SELECT id, email, password_hash, email_verified_at
     FROM users
     WHERE email = $1
     LIMIT 1`,
    ['platform-admin@example.com']
  );

  assert.equal(createdUser.rows[0].email_verified_at instanceof Date, true);

  const storedHashBefore = createdUser.rows[0].password_hash;
  assert.equal(await compare('Password123!', storedHashBefore), true);

  const secondResult = await seedPlatformAdmin(context.pool, {
    email: 'platform-admin@example.com',
    password: 'DifferentPassword123!'
  });

  assert.equal(secondResult.created, false);
  assert.equal(secondResult.user.id, firstResult.user.id);
  assert.equal(secondResult.user.email, 'platform-admin@example.com');

  const existingUser = await context.pool.query(
    `SELECT id, email, password_hash, email_verified_at
     FROM users
     WHERE email = $1
     LIMIT 1`,
    ['platform-admin@example.com']
  );

  assert.equal(existingUser.rows[0].password_hash, storedHashBefore);
  assert.equal(existingUser.rows[0].email_verified_at instanceof Date, true);
  assert.equal(await compare('DifferentPassword123!', existingUser.rows[0].password_hash), false);

  console.log('platform admin seed utility checks passed');
} finally {
  await context.close();
}
