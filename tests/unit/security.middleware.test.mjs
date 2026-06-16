import assert from 'node:assert/strict';
import {
  FixedWindowLimiter,
  hasAllowedBrowserOrigin,
  normalizeEmailForSecurity,
  requiresCsrfValidation
} from '../../apps/api/dist/platform/http/security-middleware.js';

const limiter = new FixedWindowLimiter(() => now);
let now = 0;

const first = limiter.consume('public-ingest', 2, 1_000);
assert.equal(first.allowed, true);
assert.equal(first.count, 1);

const second = limiter.consume('public-ingest', 2, 1_000);
assert.equal(second.allowed, true);
assert.equal(second.count, 2);

const third = limiter.consume('public-ingest', 2, 1_000);
assert.equal(third.allowed, false);
assert.equal(third.retryAfterSeconds, 1);

now = 1_001;
const afterWindow = limiter.consume('public-ingest', 2, 1_000);
assert.equal(afterWindow.allowed, true);
assert.equal(afterWindow.count, 1);

assert.equal(normalizeEmailForSecurity(' User@Example.com '), 'user@example.com');
assert.equal(normalizeEmailForSecurity('   '), null);
assert.equal(normalizeEmailForSecurity(null), null);

const csrfProtectedRequest = {
  method: 'POST',
  path: '/organizations',
  headers: {
    cookie: 'meridian_session=session-token'
  }
};

assert.equal(
  requiresCsrfValidation(csrfProtectedRequest, { sessionCookieName: 'meridian_session' }),
  true
);

assert.equal(
  requiresCsrfValidation(
    {
      method: 'GET',
      path: '/advertisers',
      headers: {
        cookie: 'meridian_session=session-token'
      }
    },
    { sessionCookieName: 'meridian_session' }
  ),
  false
);

assert.equal(
  requiresCsrfValidation(
    {
      method: 'POST',
      path: '/auth/login',
      headers: {}
    },
    { sessionCookieName: 'meridian_session' }
  ),
  false
);

assert.equal(
  hasAllowedBrowserOrigin(
    {
      headers: {
        origin: 'http://localhost:3000'
      }
    },
    {
      corsAllowedOrigins: ['http://localhost:3000']
    }
  ),
  true
);

assert.equal(
  hasAllowedBrowserOrigin(
    {
      headers: {
        referer: 'http://localhost:3000/team'
      }
    },
    {
      corsAllowedOrigins: ['http://localhost:3000']
    }
  ),
  true
);

assert.equal(
  hasAllowedBrowserOrigin(
    {
      headers: {
        origin: 'https://evil.example'
      }
    },
    {
      corsAllowedOrigins: ['http://localhost:3000']
    }
  ),
  false
);

console.log('security middleware unit checks passed');
