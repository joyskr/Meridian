import assert from 'node:assert/strict';
import { resolvePostLoginDestination } from '../../apps/web/lib/post-login-routing.js';

const requests = [];

async function fetchOk(url, init) {
  requests.push({ url, init });
  return {
    ok: true,
    status: 200
  };
}

async function fetchForbidden(url, init) {
  requests.push({ url, init });
  return {
    ok: false,
    status: 403
  };
}

const internalDestination = await resolvePostLoginDestination({
  baseUrl: 'http://localhost:4000',
  email: 'admin@example.com',
  platformAdminEmails: 'admin@example.com',
  fetchImpl: fetchOk
});

assert.equal(internalDestination, '/internal');
assert.equal(requests.length, 0);

const onboardingDestination = await resolvePostLoginDestination({
  baseUrl: 'http://localhost:4000',
  email: 'owner@example.com',
  platformAdminEmails: 'admin@example.com',
  fetchImpl: fetchForbidden
});

assert.equal(onboardingDestination, '/onboarding');
assert.equal(requests[0].url, 'http://localhost:4000/internal/organizations?sort_by=name&sort_direction=asc&page=1&page_size=1');
assert.equal(requests[0].init.credentials, 'include');

console.log('post-login routing unit checks passed');
