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
