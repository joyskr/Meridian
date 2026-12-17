import assert from 'node:assert/strict';
import request from 'supertest';
import { createAuthTestContext } from '../helpers/auth-test-context.mjs';
import {
  createVerifiedUser,
  loginAgent,
  createOrganization,
  createBrowserAgent,
} from '../helpers/membership-scenarios.mjs';
import {
  createTrackedConversionFixture,
  ingestFinalizedConversion,
} from '../helpers/conversion-scenarios.mjs';
const ctx = await createAuthTestContext({
  RESEND_API_KEY: '',
  PUBLISHER_EMAIL_FROM: '',
});
try {
  await createVerifiedUser(ctx, 'workspace-owner@example.test');
  const { agent } = await loginAgent(ctx, 'workspace-owner@example.test');
  await createOrganization(agent, 'Publisher Workspace');
  const f = await createTrackedConversionFixture(ctx, agent, {
    payoutOverrides: [{ event_code: 'sale', publisher_payout_amount: '3.25' }],
  });
  const admin = '/publishers/' + f.publisher.id + '/portal';
  const invite = (
    await agent
      .post(admin)
      .send({ action: 'invite', email: 'partner@example.test' })
      .expect(200)
  ).body;
  const portal = createBrowserAgent(ctx);
  await portal
    .post('/publisher/activate')
    .send({
      token: new URL(invite.link).hash.slice(1),
      password: 'PartnerPassword!',
    })
    .expect(200);
  await portal
    .post('/publisher/login')
    .send({
      publisher_id: f.publisher.id,
      email: 'partner@example.test',
      password: 'PartnerPassword!',
    })
    .expect(200);
  const base = '/publisher/offers',
    dash = '/publisher/dashboard';
  const convert = async (event) =>
    ingestFinalizedConversion(ctx, {
      advertiserId: f.advertiser.id,
      clickId: f.click.id,
      eventType: 'sale',
      externalEventId: event,
    });
  const approved = await convert('approved');
  const initial = (await portal.get(dash).expect(200)).body;
  assert.deepEqual(initial.metrics, {
    clicks: 1,
    conversions: 1,
    conversion_rate: 100,
    earnings: '3.25',
    epc: '3.2500',
  });
  assert.equal(initial.trend.length, 30);
  assert.equal(
    initial.trend.reduce((n, r) => n + r.conversions, 0),
    1
  );
  assert.equal(initial.top_offers[0].earnings, '3.25');
  await portal.get(dash + '?days=6').expect(400);
  assert.equal(
    (await portal.get(dash + '?days=7').expect(200)).body.trend.length,
    7
  );
  assert.equal(
    (await portal.get(dash + '?days=90').expect(200)).body.trend.length,
    90
  );
  await agent
    .patch('/offer-assignments/' + f.assignment.id)
    .send({ postback_percent: 0 })
    .expect(200);
  await convert('hidden');
  assert.deepEqual((await portal.get(dash)).body.metrics, initial.metrics);
  await ctx.pool.query('UPDATE conversions SET finalized_at=$1 WHERE id=$2', [
    new Date(Date.now() - 40 * 86400000),
    approved.id,
  ]);
  assert.equal((await portal.get(dash)).body.metrics.conversions, 0);
  assert.equal(
    (await portal.get(dash + '?days=90')).body.metrics.conversions,
    1
  );
  await ctx.pool.query('UPDATE conversions SET finalized_at=$1 WHERE id=$2', [
    new Date(),
    approved.id,
  ]);
  const list = (await portal.get(base).expect(200)).body;
  assert.equal(list.campaigns.length, 1);
  assert.equal(list.campaigns[0].events[0].payout, '3.25');
  const detail = (await portal.get(base + '/' + f.assignment.id).expect(200))
    .body.campaign;
  assert.equal(detail.tracking_path, f.assignment.tracking_link.tracking_path);
  const serialized = JSON.stringify(detail);
  for (const field of [
    'advertiser_payout',
    'advertiser_id',
    'payout_percent',
    'postback',
    'visibility',
    'callback',
    'notes',
    'redirect_url',
    'tracking_token',
  ])
    assert.ok(!serialized.includes(field), field);
  await portal.get(base + '/unknown').expect(404);
  assert.equal((await portal.get(base + '?q=%25')).body.campaigns.length, 0);
  assert.equal((await portal.get(base + '?page=1')).body.campaigns.length, 0);
  await agent
    .patch('/offer-assignments/' + f.assignment.id)
    .send({ payout_overrides: [] })
    .expect(200);
  assert.equal(
    (await portal.get(base)).body.campaigns[0].events[0].payout,
    '4.00'
  );
  assert.equal((await portal.get(dash)).body.metrics.earnings, '3.25');
  assert.equal(
    (await portal.get(base + '?q=missing')).body.campaigns.length,
    0
  );
  const other = await createTrackedConversionFixture(ctx, agent, {
    advertiserName: 'Other advertiser',
    publisherName: 'Other publisher',
    offerName: 'Other offer',
    trackingSlug: 'other',
  });
  await portal.get(base + '/' + other.assignment.id).expect(404);
  assert.equal((await portal.get(base)).body.campaigns.length, 1);
  await agent
    .post('/offer-assignments/' + f.assignment.id + '/pause')
    .expect(200);
  const paused = (await portal.get(base + '/' + f.assignment.id)).body.campaign;
  assert.equal(paused.available, false);
  assert.ok(!('tracking_path' in paused));
  await agent
    .post('/offer-assignments/' + f.assignment.id + '/resume')
    .expect(200);
  await agent
    .post(admin)
    .send({ action: 'permissions', conversions: true, earnings: false })
    .expect(200);
  const privateDash = (await portal.get(dash)).body;
  assert.ok(!('earnings' in privateDash.metrics));
  assert.ok(!('earnings' in privateDash.trend[0]));
  assert.ok(!('earnings' in privateDash.top_offers[0]));
  assert.ok(
    !('payout' in (await portal.get(base)).body.campaigns[0].events[0])
  );
  await agent
    .post(admin)
    .send({ action: 'permissions', conversions: false, earnings: false })
    .expect(200);
  const denied = (await portal.get(dash)).body;
  assert.deepEqual(denied.metrics, { clicks: 1 });
  assert.equal(denied.top_offers.length, 0);
  assert.ok(!('conversions' in denied.trend[0]));
  const anonymous = request(ctx.app);
  await anonymous.get(dash).expect(401);
  await anonymous.get(base).expect(401);
  await agent.get(dash).expect(401);
  await agent.post(admin).send({ action: 'suspend' }).expect(200);
  await portal.get(dash).expect(401);
  await portal.get(base + '/' + f.assignment.id).expect(401);
  console.log('Publisher workspace checks passed');
} finally {
  await ctx.close();
}
