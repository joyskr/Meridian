import assert from 'node:assert/strict';
import request from 'supertest';
import { createAuthTestContext } from '../helpers/auth-test-context.mjs';
import {
  createOrganization,
  createVerifiedUser,
  loginAgent,
  addOrganizationMember,
} from '../helpers/membership-scenarios.mjs';
import {
  createTrackedConversionFixture,
  ingestFinalizedConversion,
} from '../helpers/conversion-scenarios.mjs';
const ctx = await createAuthTestContext({ PUBLIC_INGEST_RATE_LIMIT_MAX: 100 });
try {
  await createVerifiedUser(ctx, 'risk@example.test');
  const { agent } = await loginAgent(ctx, 'risk@example.test');
  const { organization } = await createOrganization(agent, 'Risk');
  const f = await createTrackedConversionFixture(ctx, agent);
  const base = '/traffic-reviews';
  const convert = (clickId, externalEventId) =>
    ingestFinalizedConversion(ctx, {
      advertiserId: f.advertiser.id,
      clickId,
      externalEventId,
      eventType: 'sale',
    });
  const click = async (ua) => {
    await request(ctx.app)
      .get(f.assignment.tracking_link.tracking_path)
      .set('User-Agent', ua)
      .expect(302);
    return (await agent.get('/tracking/clicks')).body.clicks[0].id;
  };
  const bot = await click('ExampleBot/1.0');
  const first = await convert(bot, 'one');
  const second = await convert(bot, 'two');
  const pending = (await agent.get(base).expect(200)).body;
  assert.equal(pending.counts.pending, 2);
  assert.match(pending.items[0].signals, /automated_client/);
  assert.equal(pending.items[0].converted, 1);
  const count = async () =>
    (await agent.post('/payout-batches/preview').expect(200)).body.preview
      .payout_count;
  assert.equal(await count(), 0);
  const decision = { state: 'released', note: 'Verified order' };
  await addOrganizationMember(ctx, {
    organizationId: organization.id,
    email: 'analyst@risk.test',
    role: 'analyst',
  });
  const { agent: reader } = await loginAgent(ctx, 'analyst@risk.test');
  await reader
    .post('/organizations/select-active')
    .send({ organization_id: organization.id })
    .expect(200);
  await reader.get(base).expect(200);
  await reader
    .post(base + '/' + first.id)
    .send(decision)
    .expect(403);
  await agent
    .post(base + '/' + first.id)
    .send({ ...decision, note: ' ' })
    .expect(400);
  await agent
    .post(base + '/' + first.id)
    .send(decision)
    .expect(200);
  await agent
    .post(base + '/' + first.id)
    .send(decision)
    .expect(409);
  await agent
    .post(base + '/' + second.id)
    .send({ state: 'excluded', note: 'Duplicate order' })
    .expect(200);
  assert.equal(await count(), 1);
  assert.equal(
    (await agent.post('/payout-batches').expect(201)).body.batch.payouts.length,
    1
  );
  assert.equal(
    (
      await ctx.pool.query(
        "SELECT id FROM audit_logs WHERE action='traffic_review'"
      )
    ).rows.length,
    2
  );
  for (let n = 0; n < 18; n++) await click('Mozilla/5.0');
  const flags = (await agent.get(base + '?state=clicks').expect(200)).body
    .items;
  assert.ok(flags.some((c) => c.signals.includes('ip_burst')));
  const clicks = (await agent.get('/tracking/clicks')).body.clicks.filter(
    (c) => c.id !== bot
  );
  for (const c of clicks.slice(0, 15)) await convert(c.id, c.id);
  const queue = (await agent.get(base)).body;
  assert.ok(
    queue.items.some(
      (r) =>
        r.signals.includes('high_conversion_rate') &&
        r.converted === 16 &&
        r.clicks === 20
    )
  );
  const held = queue.items[0].conversion_id;
  await createOrganization(agent, 'Other');
  assert.equal((await agent.get(base)).body.items.length, 0);
  await agent
    .post(base + '/' + held)
    .send(decision)
    .expect(409);
  console.log('Traffic reviews passed');
} finally {
  await ctx.close();
}
