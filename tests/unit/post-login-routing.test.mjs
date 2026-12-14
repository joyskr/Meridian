import assert from 'node:assert/strict';
import { resolvePostLoginDestination } from '../../apps/web/lib/post-login-routing.js';

assert.equal(resolvePostLoginDestination({ platform_admin: true }), '/internal');
assert.equal(resolvePostLoginDestination({ platform_admin: false }), '/onboarding');
assert.equal(resolvePostLoginDestination({}), '/onboarding');
console.log('post-login routing unit checks passed');
