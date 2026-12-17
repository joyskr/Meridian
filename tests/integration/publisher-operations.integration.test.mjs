import assert from 'node:assert/strict';
import request from 'supertest';
import { createAuthTestContext } from '../helpers/auth-test-context.mjs';
import {
  createOrganization,
  createVerifiedUser,
  loginAgent,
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
  await createVerifiedUser(ctx, 'operations-owner@example.test');
  const { agent } = await loginAgent(ctx, 'operations-owner@example.test');
  const { organization } = await createOrganization(agent, 'Operations');
  const f = await createTrackedConversionFixture(ctx, agent, {
    clickQuery: '?sub1=%3DSUM(A1)&utm_source=news',
  });
  const admin = '/publishers/' + f.publisher.id + '/portal',
    path = '/publisher/postbacks';
  const email = 'publisher@example.test',
    password = 'PartnerPassword!';
  const invite = (
    await agent.post(admin).send({ action: 'invite', email }).expect(200)
  ).body;
  const portal = createBrowserAgent(ctx);
  await portal
    .post('/publisher/activate')
    .send({ token: new URL(invite.link).hash.slice(1), password })
    .expect(200);
  await portal
    .post('/publisher/login')
    .send({ publisher_id: f.publisher.id, email, password })
    .expect(200);
  const permission = (patch) =>
    agent
      .post(admin)
      .send({
        action: 'permissions',
        conversions: true,
        earnings: true,
        ...patch,
      })
      .expect(200);
  ctx.runtime.portal.callbacks.lookup = async () => '8.8.8.8';
  const calls = [];
  ctx.runtime.portal.callbacks.send = async (...args) => {
    calls.push(args);
    return 204;
  };
  const callback = {
    action: 'save',
    callback_url:
      'https://partner.example/c?id={conversion_id}&ref={sub1}&p={payout}',
    method: 'POST',
  };
  await portal.post(path).send(callback).expect(403);
  await permission({ manage_postbacks: true, retry_postbacks: true });
  await portal
    .post(path)
    .send({ ...callback, callback_url: 'https://127.0.0.1/' })
    .expect(400);
  await portal
    .post(path)
    .send({
      ...callback,
      callback_url: 'https://partner.example/?adv={advertiser_id}',
    })
    .expect(400);
  await portal.post(path).send(callback).expect(200);
  await portal.post(path).send({ action: 'test' }).expect(200);
  assert.equal(calls[0][0].searchParams.get('p'), '0.00');
  assert.equal(calls[0][2], 'POST');
  const convert = (externalEventId, clickId = f.click.id) =>
    ingestFinalizedConversion(ctx, {
      advertiserId: f.advertiser.id,
      clickId,
      eventType: 'sale',
      externalEventId,
    });
  const approved = await convert('approved');
  const job = await ctx.pool.query(
    'SELECT * FROM publisher_callbacks WHERE conversion_id=$1',
    [approved.id]
  );
  assert.equal(job.rows[0].method, 'POST');
  await ctx.pool.query(
    "UPDATE publisher_callbacks SET state='failed',http_status=400,attempts=3 WHERE conversion_id=$1",
    [approved.id]
  );
  let history = (await portal.get(path).expect(200)).body;
  assert.equal(history.deliveries.length, 1);
  assert.equal(history.deliveries[0].retryable, true);
  assert.ok(!JSON.stringify(history.deliveries).includes('https://'));
  await portal
    .post(path)
    .send({ action: 'retry', conversion_id: approved.id })
    .expect(200);
  await portal
    .post(path)
    .send({ action: 'retry', conversion_id: approved.id })
    .expect(409);
  await agent
    .patch('/offer-assignments/' + f.assignment.id)
    .send({ postback_percent: 0 })
    .expect(200);
  const hidden = await convert('hidden');
  assert.equal((await portal.get(path)).body.deliveries.length, 1);
  await agent
    .patch('/offer-assignments/' + f.assignment.id)
    .send({ postback_percent: 100 })
    .expect(200);
  await request(ctx.app)
    .get(f.assignment.tracking_link.tracking_path + '?sub1=held-only')
    .set('User-Agent', 'ExampleBot/1')
    .expect(302);
  const bot = (await agent.get('/tracking/clicks')).body.clicks[0].id;
  const held = await convert('held', bot);
  const reports = '/publisher/reports';
  assert.equal(
    (await portal.get(reports + '?sub1=held-only')).body.summary.conversions,
    0
  );
  assert.equal(
    (await portal.get(reports + '?sub1=held-only')).body.summary.earnings,
    '0.00'
  );
  assert.ok(
    !(await portal.get(reports + '?type=conversions&format=csv')).text.includes(
      held.id
    )
  );
  await agent
    .post('/traffic-reviews/' + held.id)
    .send({ state: 'excluded', note: 'Invalid order' })
    .expect(200);
  let report = (await portal.get(reports).expect(200)).body;
  assert.equal(report.summary.conversions, 1);
  assert.equal(report.summary.earnings, '4.00');
  report = (await portal.get(reports + '?group_by=sub1').expect(200)).body;
  assert.equal(report.rows.find((r) => r.bucket === '=SUM(A1)').conversions, 1);
  for (const group of ['offer', 'date', 'sub2', 'utm_source', 'utm_term']) {
    const grouped = (
      await portal.get(reports + '?group_by=' + group).expect(200)
    ).body;
    assert.equal(
      grouped.rows.reduce((n, r) => n + r.clicks, 0),
      2
    );
    assert.equal(
      grouped.rows.reduce((n, r) => n + r.conversions, 0),
      1
    );
  }
  const raw = (await portal.get(reports + '?type=conversions').expect(200))
    .body;
  assert.deepEqual(
    raw.rows.map((r) => r.conversion_id),
    [approved.id]
  );
  assert.equal(raw.rows[0].sub1, '=SUM(A1)');
  assert.ok(!JSON.stringify(raw).includes(hidden.id));
  const clicks = (await portal.get(reports + '?type=clicks').expect(200)).body;
  assert.equal(clicks.rows.length, 2);
  for (const col of [
    'request_ip_hash',
    'request_user_agent',
    'advertiser_id',
    'request_referer',
  ])
    assert.ok(!JSON.stringify(clicks).includes(col));
  const csv = await portal.get(reports + '?type=clicks&format=csv').expect(200);
  assert.match(csv.headers['content-type'], /text\/csv/);
  assert.match(csv.text, /"'=SUM\(A1\)"/);
  assert.equal(
    (await portal.get(reports + '?sub1=missing')).body.rows.length,
    0
  );
  assert.equal(
    (await portal.get(reports + '?type=conversions&page=1')).body.rows.length,
    0
  );
  await portal.get(reports + '?from=2025-02-30').expect(400);
  await portal.get(reports + '?from=2020-01-01&to=2025-01-01').expect(400);
  await portal.get(reports + '?group_by=advertiser').expect(400);
  await portal.get(reports + '?from=0000-01-01&to=0000-01-02').expect(400);
  await portal.get(reports + '?from=2026-02-03&to=2026-02-02').expect(400);
  const filtered = (
    await portal
      .get(reports + '?offer_id=' + f.offer.id + '&utm_source=news')
      .expect(200)
  ).body;
  assert.equal(filtered.summary.conversions, 1);
  const sibling = await createTrackedConversionFixture(ctx, agent, {
    advertiserName: 'Other advertiser',
    publisherName: 'Other publisher',
    offerName: 'Other offer',
    trackingSlug: 'sibling',
  });
  await portal.get(reports + '?offer_id=' + sibling.offer.id).expect(404);
  await portal
    .post(path)
    .send({ action: 'retry', conversion_id: 'other' })
    .expect(409);
  await permission({ earnings: false });
  report = (await portal.get(reports).expect(200)).body;
  assert.ok(!('earnings' in report.summary));
  assert.ok(!('earnings' in report.rows[0]));
  assert.ok(
    !(
      'payout' in (await portal.get(reports + '?type=conversions')).body.rows[0]
    )
  );
  assert.ok(
    !(await portal.get(reports + '?format=csv')).text.includes('earnings')
  );
  assert.equal((await portal.get(path)).body.configured, false);
  await portal.post(path).send(callback).expect(400);
  await permission({ export_reports: false });
  await portal.get(reports + '?format=csv').expect(403);
  await permission({ conversions: false });
  assert.deepEqual((await portal.get(reports)).body.summary, { clicks: 2 });
  await portal.get(reports + '?type=conversions').expect(403);
  assert.equal((await portal.get(path)).body.deliveries.length, 0);
  await permission({ reports: false });
  await portal.get(reports).expect(403);
  await permission({
    reports: true,
    export_reports: true,
    manage_postbacks: true,
    retry_postbacks: true,
  });
  ctx.runtime.portal.callbacks.lookup = async () => {
    await permission({ earnings: false });
    return '8.8.8.8';
  };
  await portal.post(path).send(callback).expect(400);
  await permission({ earnings: true });
  ctx.runtime.portal.callbacks.lookup = async () => '8.8.8.8';
  await agent
    .post('/integrations/publishers/' + f.publisher.id)
    .send({ action: 'save', callback_url: null, method: 'GET' })
    .expect(200);
  await portal
    .post(path)
    .send({
      ...callback,
      callback_url: 'https://partner.example/x?id={conversion_id}',
      method: 'GET',
    })
    .expect(200);
  ctx.runtime.integrations.lookup = async () => '8.8.8.8';
  await agent
    .post('/integrations/publishers/' + f.publisher.id)
    .send({
      action: 'save',
      callback_url: 'https://agency.example/private?key=secret',
      method: 'GET',
    })
    .expect(200);
  history = (await portal.get(path)).body;
  assert.equal(history.agency_managed, true);
  assert.ok(!('callback_url' in history));
  await portal.post(path).send({ action: 'test' }).expect(409);
  await portal
    .post(path)
    .send({ ...callback, callback_url: null })
    .expect(409);
  await portal
    .post(path)
    .set('Origin', 'https://evil.example')
    .send(callback)
    .expect(403);
  await request(ctx.app).get(path).expect(401);
  await agent.get(reports).expect(401);
  assert.ok(
    (await agent.get(admin)).body.activity.some(
      (r) => r.action === 'callback_save'
    )
  );
  await ctx.pool.query(
    "UPDATE subscriptions SET status='suspended' WHERE organization_id=$1",
    [organization.id]
  );
  await portal.post(path).send({ action: 'test' }).expect(403);
  await portal.get(reports).expect(200);
  await ctx.pool.query(
    "UPDATE subscriptions SET status='active' WHERE organization_id=$1",
    [organization.id]
  );
  await createOrganization(agent, 'Separate');
  const outsider = await createTrackedConversionFixture(ctx, agent);
  await portal.get(reports + '?offer_id=' + outsider.offer.id).expect(404);
  assert.equal((await portal.get(reports)).body.summary.conversions, 1);
  await agent
    .post('/organizations/select-active')
    .send({ organization_id: organization.id })
    .expect(200);
  const extra = [];
  for (let i = 0; i < 26; i++) extra.push(await convert('page-' + i));
  const firstPage = (
    await portal.get(reports + '?type=conversions').expect(200)
  ).body;
  const secondPage = (
    await portal.get(reports + '?type=conversions&page=1').expect(200)
  ).body;
  assert.equal(firstPage.rows.length, 25);
  assert.equal(firstPage.more, true);
  assert.equal(secondPage.rows.length, 2);
  assert.equal(secondPage.more, false);
  assert.equal(firstPage.summary.conversions, 27);
  assert.equal(secondPage.summary.conversions, 27);
  const fullExport = await portal
    .get(reports + '?type=conversions&format=csv')
    .expect(200);
  for (const c of extra) assert.ok(fullExport.text.includes(c.id));
  assert.ok(!fullExport.text.includes(hidden.id));
  await agent.post(admin).send({ action: 'suspend' }).expect(200);
  await portal.get(reports).expect(401);
  await portal.get(path).expect(401);
  console.log('Publisher operations passed');
} finally {
  await ctx.close();
}
