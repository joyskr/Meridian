import assert from 'node:assert/strict';
import request from 'supertest';
import { createAuthTestContext } from '../helpers/auth-test-context.mjs';
import {
  createOrganization,
  createVerifiedUser,
  loginAgent,
  createBrowserAgent,
  addOrganizationMember,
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
  await createVerifiedUser(ctx, 'portal-owner@example.test');
  const { agent } = await loginAgent(ctx, 'portal-owner@example.test');
  const { organization } = await createOrganization(agent, 'Portal Agency');
  const f = await createTrackedConversionFixture(ctx, agent);
  const id = f.publisher.id,
    admin = '/publishers/' + id + '/portal',
    email = 'partner@example.test',
    password = 'publisher-test-password';
  const change = async (action, opts = {}) =>
    (
      await agent
        .post(admin)
        .send({ action, ...opts })
        .expect(200)
    ).body;
  const token = (r) => new URL(r.link).hash.slice(1);
  const portal = createBrowserAgent(ctx);
  const login = (pass = password) =>
    portal
      .post('/publisher/login')
      .send({ publisher_id: id, email, password: pass });
  const session = '/publisher/session',
    conversions = '/publisher/conversions';
  const activate = (data, pass = password) =>
    portal
      .post('/publisher/activate')
      .send({ token: token(data), password: pass });
  await agent.get(session).expect(401);
  await addOrganizationMember(ctx, {
    organizationId: organization.id,
    email: 'manager-portal@example.test',
    role: 'manager',
  });
  const { agent: manager } = await loginAgent(
    ctx,
    'manager-portal@example.test'
  );
  await manager
    .post('/organizations/select-active')
    .send({ organization_id: organization.id });
  await manager.post(admin).send({ action: 'invite', email }).expect(403);
  const first = await change('invite', { email });
  const expiredInvite = await change('resend');
  await ctx.pool.query(
    'UPDATE publisher_accounts SET challenge_expires=$1 WHERE publisher_id=$2',
    [new Date(0), id]
  );
  await activate(expiredInvite).expect(400);
  const invite = await change('resend');
  await activate(first).expect(400);
  await activate(invite).expect(200);
  await activate(invite).expect(400);
  await login().expect(200);
  await portal.get('/publishers').expect(401);
  await portal.get('/conversions').expect(401);
  await portal.get('/organizations/current').expect(401);
  assert.equal((await portal.get(session).expect(200)).body.publisher_id, id);
  await portal
    .post('/publisher/logout')
    .set('Origin', 'https://evil.example')
    .expect(403);
  const convert = (externalEventId, clickId = f.click.id) =>
    ingestFinalizedConversion(ctx, {
      advertiserId: f.advertiser.id,
      clickId,
      eventType: 'sale',
      externalEventId,
    });
  const yes = await convert('yes');
  await agent
    .patch('/offer-assignments/' + f.assignment.id)
    .send({ postback_percent: 0 })
    .expect(200);
  const hidden = await convert('no');
  const list = async () =>
    (await portal.get(conversions).expect(200)).body.conversions;
  assert.deepEqual(
    (await list()).map((r) => r.id),
    [yes.id]
  );
  const detail = await portal.get(conversions + '/' + yes.id).expect(200);
  assert.deepEqual(Object.keys(detail.body.conversion).sort(), [
    'click_id',
    'event_type',
    'finalized_at',
    'id',
    'offer',
    'payout',
  ]);
  await portal.get(conversions + '/' + hidden.id).expect(404);
  await agent
    .patch('/offer-assignments/' + f.assignment.id)
    .send({ postback_percent: 100, conversion_visibility_percent: 0 })
    .expect(200);
  await convert('invisible');
  await agent
    .patch('/offer-assignments/' + f.assignment.id)
    .send({ conversion_visibility_percent: 100 })
    .expect(200);
  await agent.post('/conversions/' + hidden.id + '/reprocess').expect(200);
  await portal.get(conversions + '/' + hidden.id).expect(404);
  ctx.runtime.integrations.lookup = async () => '8.8.8.8';
  await agent
    .post('/integrations/publishers/' + id)
    .send({
      action: 'save',
      callback_url: 'https://example.test/order?id={conversion_id}',
      method: 'GET',
    })
    .expect(200);
  await request(ctx.app)
    .get(f.assignment.tracking_link.tracking_path)
    .set('User-Agent', 'ExampleBot/1.0')
    .expect(302);
  const bot = (await agent.get('/tracking/clicks')).body.clicks[0].id;
  const held = await convert('hold', bot),
    excluded = await convert('exclude', bot);
  assert.equal((await list()).length, 1);
  assert.equal(
    (await ctx.pool.query('SELECT * FROM publisher_callbacks')).rows.length,
    0
  );
  for (const [c, state] of [
    [held, 'released'],
    [excluded, 'excluded'],
  ])
    await agent
      .post('/traffic-reviews/' + c.id)
      .send({ state, note: 'checked' })
      .expect(200);
  const calls = [];
  ctx.runtime.integrations.send = async (url, id) => {
    calls.push(id);
    return 503;
  };
  await ctx.runtime.integrations.drain();
  assert.deepEqual(calls, [held.id]);
  assert.equal((await list()).length, 2);
  await portal.get(conversions + '/' + excluded.id).expect(404);
  const legacy = await convert('migrated', bot);
  await ctx.pool.query(
    "INSERT INTO publisher_callbacks(conversion_id,organization_id,assignment_id,target,state,inherited) VALUES ($1,$2,$3,$4,'held',true)",
    [
      legacy.id,
      organization.id,
      f.assignment.id,
      'https://example.test/order?id=' + legacy.id,
    ]
  );
  await agent
    .post('/traffic-reviews/' + legacy.id)
    .send({ state: 'released', note: 'Checked legacy hold' })
    .expect(200);
  await ctx.runtime.integrations.drain();
  assert.deepEqual(calls, [held.id, legacy.id]);
  await change('permissions', { conversions: true, earnings: false });
  assert.ok(!('payout' in (await list())[0]));
  await change('permissions', { conversions: false, earnings: false });
  await portal.get(conversions).expect(403);
  await portal.get(conversions + '/' + yes.id).expect(403);
  await change('suspend');
  await portal.get(session).expect(401);
  await change('resume');
  await portal.get(session).expect(401);
  await login().expect(200);
  const reset = await change('reset');
  await activate(reset, password + '2').expect(200);
  await portal.get(session).expect(401);
  await login().expect(401);
  await login(password + '2').expect(200);
  await portal.post('/publisher/logout').expect(204);
  await portal.get(session).expect(401);
  await login(password + '2').expect(200);
  await change('permissions', { conversions: true, earnings: true });
  const sibling = await createTrackedConversionFixture(ctx, agent, {
    advertiserName: 'Sibling advertiser',
    offerName: 'Sibling offer',
    trackingSlug: 'sibling',
    publisherName: 'Sibling publisher',
  });
  const siblingOrder = await ingestFinalizedConversion(ctx, {
    advertiserId: sibling.advertiser.id,
    clickId: sibling.click.id,
    eventType: 'sale',
    externalEventId: 'sibling',
  });
  await portal.get(conversions + '/' + siblingOrder.id).expect(404);
  assert.equal((await list()).length, 3);
  await createOrganization(agent, 'Separate Agency');
  await agent.get(admin).expect(404);
  const other = await createTrackedConversionFixture(ctx, agent);
  const otherConversion = await ingestFinalizedConversion(ctx, {
    advertiserId: other.advertiser.id,
    clickId: other.click.id,
    eventType: 'sale',
    externalEventId: 'other',
  });
  await portal.get(conversions + '/' + otherConversion.id).expect(404);
  const otherAccess = (
    await agent
      .post('/publishers/' + other.publisher.id + '/portal')
      .send({ action: 'invite', email })
      .expect(200)
  ).body;
  await activate(otherAccess, password + 'other').expect(200);
  const otherPortal = createBrowserAgent(ctx);
  await otherPortal
    .post('/publisher/login')
    .send({
      publisher_id: other.publisher.id,
      email,
      password: password + 'other',
    })
    .expect(200);
  await otherPortal.get(conversions + '/' + yes.id).expect(404);
  assert.deepEqual(
    (await otherPortal.get(conversions).expect(200)).body.conversions.map(
      (c) => c.id
    ),
    [otherConversion.id]
  );
  assert.equal((await portal.get(session).expect(200)).body.publisher_id, id);
  assert.equal((await list()).length, 3);
  await agent
    .post('/organizations/select-active')
    .send({ organization_id: organization.id })
    .expect(200);
  await change('disable');
  await portal.get(session).expect(401);
  const originalFetch = globalThis.fetch;
  try {
    ctx.runtime.config.resendKey = 'mock-key';
    ctx.runtime.config.publisherFrom = 'publisher@example.test';
    let sent;
    globalThis.fetch = async (url, init) => {
      sent = { url, ...JSON.parse(init.body) };
      return { ok: true };
    };
    const response = await change('invite', { email });
    assert.deepEqual(response, { delivery: 'sent' });
    assert.equal(sent.url, 'https://api.resend.com/emails');
    assert.deepEqual(sent.to, [email]);
    assert.match(sent.text, /publisher\/activate#/);
    globalThis.fetch = async () => ({ ok: false });
    assert.deepEqual(await change('resend'), { delivery: 'failed' });
  } finally {
    globalThis.fetch = originalFetch;
    ctx.runtime.config.resendKey = '';
  }
  const reissued = await change('resend');
  await agent.post('/publishers/' + id + '/archive').expect(200);
  await activate(reissued).expect(400);
  console.log('Portal passed');
} finally {
  await ctx.close();
}
