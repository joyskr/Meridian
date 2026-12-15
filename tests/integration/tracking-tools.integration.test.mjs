import assert from 'node:assert/strict';
import request from 'supertest';
import { createAuthTestContext } from '../helpers/auth-test-context.mjs';
import {
  createOrganization,
  createVerifiedUser,
  loginAgent,
} from '../helpers/membership-scenarios.mjs';
import { createTrackedConversionFixture } from '../helpers/conversion-scenarios.mjs';
import { drainCallbacks } from '../../apps/api/dist/modules/tracking/callbacks.js';
const ctx = await createAuthTestContext({
  ENCRYPTION_KEY: 'ab'.repeat(32),
});
ctx.runtime.integrations.lookup = async (host) =>
  host === 'partner.example' ? '8.8.8.8' : '';
try {
  await createVerifiedUser(ctx, 'tools@example.test');
  const { agent } = await loginAgent(ctx, 'tools@example.test');
  await createOrganization(agent, 'Tools');
  const f = await createTrackedConversionFixture(ctx, agent, {
    redirectUrl: 'https://shop.example/start?cid={click_id}&ref={sub1}',
    clickQuery: '?sub1=a%26b',
  });
  const path = '/tracking/assignments/' + f.assignment.id;
  const detail = await agent.get(path).expect(200);
  assert.equal(detail.body.advertiser_id, f.advertiser.id);
  await agent
    .patch(path)
    .send({ callback_url: 'https://unknown.example/' })
    .expect(400);
  await agent
    .patch(path)
    .send({ callback_url: 'https://partner.example/c?x={unknown}' })
    .expect(400);
  await agent
    .patch(path)
    .send({
      callback_url:
        'https://partner.example/c?id={conversion_id}&ref={sub1}&amount={payout}',
    })
    .expect(200);
  const dry = await agent
    .post(path + '/simulate')
    .send({ event_type: 'sale', attribution: { sub1: 'a&b' } })
    .expect(200);
  assert.match(dry.body.redirect_url, /ref=a%26b/);
  assert.match(dry.body.callback_preview, /ref=a%26b/);
  assert.equal((await agent.get('/tracking/clicks')).body.clicks.length, 1);
  assert.equal((await agent.get('/conversions')).body.conversions.length, 0);
  const real = await request(ctx.app)
    .get(f.assignment.tracking_link.tracking_path + '?sub1=x%26y')
    .expect(302);
  assert.match(real.headers.location, /cid=clk_\w+&ref=x%26y/);
  const input = {
    advertiser_id: f.advertiser.id,
    event_type: 'sale',
    click_id: f.click.id,
    external_event_id: 'sale-1',
  };
  const key = f.key;
  for (const route of ['/goal', '/gpixel'])
    await request(ctx.app).get(route).query(input).expect(401);
  await request(ctx.app).post('/conversions/ingest').send(input).expect(401);
  const post = () =>
    request(ctx.app)
      .post('/conversions/ingest')
      .set('X-Postback-Key', key)
      .send(input);
  const created = await post().expect(202);
  assert.equal(created.body.conversion.status, 'finalized');
  await post().expect(200);
  const calls = [];
  const drain = () =>
    drainCallbacks(
      ctx.pool,
      ctx.runtime.config.encryptionKey,
      async (url, id) => {
        calls.push([url, id]);
        return 204;
      }
    );
  await drain();
  await drain();
  assert.equal(calls.length, 1);
  assert.equal(calls[0][0].searchParams.get('ref'), 'a&b');
  assert.equal(calls[0][1], created.body.conversion.id);
  assert.equal((await agent.get(path)).body.deliveries[0].state, 'delivered');
  await agent
    .patch('/offer-assignments/' + f.assignment.id)
    .send({ postback_percent: 0 })
    .expect(200);
  input.external_event_id = 'sale-2';
  await post().expect(202);
  await drain();
  assert.equal(calls.length, 1);
  await agent
    .patch('/offer-assignments/' + f.assignment.id)
    .send({ postback_percent: 100 })
    .expect(200);
  input.external_event_id = 'sale-retry';
  await post().expect(202);
  await drainCallbacks(
    ctx.pool,
    ctx.runtime.config.encryptionKey,
    async () => 503
  );
  const retry = (await agent.get(path)).body.deliveries.find(
    (d) => d.http_status === 503
  );
  assert.equal(retry.state, 'pending');
  await ctx.pool.query(
    'UPDATE publisher_callbacks SET next_attempt=$1 WHERE conversion_id=$2',
    [new Date(0), retry.conversion_id]
  );
  await drain();
  assert.equal(calls.length, 2);
  assert.equal(calls[1][1], retry.conversion_id);
  input.external_event_id = 'sale-disable';
  await post().expect(202);
  await agent.patch(path).send({ callback_url: null }).expect(200);
  await drain();
  assert.equal(calls.length, 2);
  await createOrganization(agent, 'Other');
  await agent.get(path).expect(404);
  console.log('Tracking tools checks passed');
} finally {
  await ctx.close();
}
