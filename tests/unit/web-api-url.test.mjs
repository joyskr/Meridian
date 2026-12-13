import assert from 'node:assert/strict';
import 'tsx/esm';
const { apiFetch } = await import('../../apps/web/lib/api.ts');

const origin = 'https://api.example.com';
for (const suffix of ['', '/', '///']) {
  process.env.NEXT_PUBLIC_API_BASE_URL = origin + suffix;
  let requested;
  globalThis.fetch = async (url) => {
    requested = url;
    return new Response(null, { status: 204 });
  };
  await apiFetch('/auth/login', { method: 'POST' });
  assert.equal(requested, origin + '/auth/login');
}
console.log('Web API URL checks passed');

const { default: config } = await import('../../apps/web/next.config.mjs');
process.env.NEXT_PUBLIC_API_PROXY_PATH = config.env.NEXT_PUBLIC_API_PROXY_PATH;
assert.deepEqual(await config.rewrites(), [
  { source: '/api/:path*', destination: origin + '/:path*' }
]);
const requests = [];
globalThis.fetch = async (url, options) => {
  requests.push(url);
  assert.equal(options.credentials, 'include');
  return new Response(null, { status: 204 });
};
await apiFetch('/auth/login', { method: 'POST' });
await apiFetch('/auth/session');
assert.deepEqual(requests, ['/api/auth/login', '/api/auth/session']);
console.log('Same-origin API checks passed');
