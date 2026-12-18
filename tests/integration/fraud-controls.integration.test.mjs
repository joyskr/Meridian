import assert from 'node:assert/strict';
import request from 'supertest';
import { createAuthTestContext } from '../helpers/auth-test-context.mjs';
import {
  createVerifiedUser,
  loginAgent,
  createOrganization,
  addOrganizationMember,
  createBrowserAgent,
} from '../helpers/membership-scenarios.mjs';
import { createTrackedConversionFixture } from '../helpers/conversion-scenarios.mjs';
const ctx = await createAuthTestContext({
  TRUSTED_PROXY_CIDRS: '127.0.0.0/8,::1/128',
  RESEND_API_KEY: '',
  PUBLISHER_EMAIL_FROM: '',
  PUBLIC_INGEST_RATE_LIMIT_MAX: 1000,
});
try {
  await createVerifiedUser(ctx, 'fraud-owner@example.test');
  const { agent } = await loginAgent(ctx, 'fraud-owner@example.test');
  const { organization } = await createOrganization(agent, 'Fraud controls');
  const f = await createTrackedConversionFixture(ctx, agent, {
    redirectUrl: 'https://shop.example/?click={click_id}',
  });
  const link = f.assignment.tracking_link.tracking_path;
  let data = (await agent.get('/fraud/settings').expect(200)).body;
  assert.equal(data.version, 0);
  assert.equal(data.settings.hold_score, 50);
  const save = async (changes) => {
    data = (
      await agent
        .patch('/fraud/settings')
        .send({
          version: data.version,
          settings: { ...data.settings, ...changes },
        })
        .expect(200)
    ).body;
    return data;
  };
  for (const role of ['analyst', 'manager', 'viewer']) {
    await addOrganizationMember(ctx, {
      organizationId: organization.id,
      email: role + '@fraud.test',
      role,
    });
    const { agent: other } = await loginAgent(ctx, role + '@fraud.test');
    await other
      .post('/organizations/select-active')
      .send({ organization_id: organization.id })
      .expect(200);
    await other.get('/fraud/settings').expect(role === 'viewer' ? 403 : 200);
    await other
      .patch('/fraud/settings')
      .send({ version: 0, settings: data.settings })
      .expect(403);
    await other
      .post('/fraud/blocks')
      .send({ kind: 'source', value: 'x', label: 'Denied' })
      .expect(403);
  }
  await agent
    .patch('/fraud/settings')
    .send({ version: 0, settings: { mode: 'monitor' } })
    .expect(400);
  await save({ min_latency_seconds: 0, max_conversions_per_click: 1 });
  await agent
    .patch('/fraud/settings')
    .send({ version: 0, settings: data.settings })
    .expect(409);
  await agent
    .patch('/fraud/settings')
    .send({
      version: data.version,
      settings: {
        ...data.settings,
        max_latency_hours: 1,
        min_latency_seconds: 3601,
      },
    })
    .expect(400);
  await agent
    .patch('/fraud/settings')
    .send({
      version: data.version,
      settings: { ...data.settings, hold_score: 0 },
    })
    .expect(400);
  data = (
    await agent
      .post('/fraud/blocks')
      .send({
        kind: 'source',
        value: 'bad-placement',
        label: 'Reviewed placement',
      })
      .expect(201)
  ).body;
  const source = data.blocks[0];
  await agent
    .post('/fraud/blocks')
    .send({ kind: 'source', value: 'bad-placement', label: 'Duplicate' })
    .expect(409);
  const before = Number(
    (await ctx.pool.query('SELECT COUNT(*) AS count FROM clicks')).rows[0].count
  );
  await request(ctx.app)
    .get(link + '?utm_source=bad-placement')
    .set('User-Agent', 'Mozilla/5.0')
    .expect(404);
  assert.equal(
    Number(
      (await ctx.pool.query('SELECT COUNT(*) AS count FROM clicks')).rows[0]
        .count
    ),
    before
  );
  assert.equal((await agent.get('/fraud/settings')).body.denials[0].count, 1);
  await agent
    .patch('/campaign-controls/offers/' + f.offer.id)
    .send({ fallback_url: 'https://fallback.example/' })
    .expect(200);
  const denied = await request(ctx.app)
    .get(link + '?utm_source=bad-placement')
    .expect(302);
  assert.equal(denied.headers.location, 'https://fallback.example/');
  await save({ mode: 'monitor' });
  const monitored = await request(ctx.app)
    .get(link + '?utm_source=bad-placement')
    .set('User-Agent', 'Mozilla/5.0')
    .expect(302);
  const monitoredClick = new URL(monitored.headers.location).searchParams.get(
    'click'
  );
  const convert = (click, event) =>
    request(ctx.app).post('/conversions/ingest').set('X-API-Key', f.key).send({
      advertiser_id: f.advertiser.id,
      click_id: click,
      event_type: 'sale',
      external_event_id: event,
    });
  const watch = (await convert(monitoredClick, 'monitor').expect(202)).body
    .conversion;
  const warning = (
    await agent.get('/traffic-reviews?state=watch')
  ).body.items.find((r) => r.conversion_id === watch.id);
  assert.equal(warning.risk_score, 100);
  assert.equal(warning.evidence.policy.mode, 'monitor');
  assert.match(
    (
      await ctx.pool.query('SELECT risk_flags FROM clicks WHERE id=$1', [
        monitoredClick,
      ])
    ).rows[0].risk_flags,
    /blocked_source/
  );
  const savedVersion = warning.policy_version;
  await save({
    mode: 'review',
    block_automated_clicks: true,
    cvr_min_clicks: 1000000,
    burst_clicks: 1000,
  });
  await request(ctx.app)
    .get(link)
    .set('User-Agent', 'ExampleBot/1.0')
    .expect(302)
    .then((r) => assert.equal(r.headers.location, 'https://fallback.example/'));
  await agent.post('/conversions/' + watch.id + '/reprocess').expect(200);
  assert.equal(
    (await agent.get('/traffic-reviews?state=watch')).body.items.find(
      (r) => r.conversion_id === watch.id
    ).policy_version,
    savedVersion
  );
  const tracked = await request(ctx.app)
    .get(link)
    .set('User-Agent', 'Mozilla/5.0')
    .expect(302);
  const click = new URL(tracked.headers.location).searchParams.get('click');
  const first = (await convert(click, 'first').expect(202)).body.conversion;
  const second = (await convert(click, 'second').expect(202)).body.conversion;
  const again = await convert(click, 'second').expect(200);
  assert.equal(again.body.conversion.id, second.id);
  const holds = (await agent.get('/traffic-reviews')).body.items;
  const repeated = holds.find((r) => r.conversion_id === second.id);
  assert.equal(repeated.risk_score, 70);
  assert.equal(repeated.evidence.same_click_events, 2);
  assert.match(repeated.signals, /repeated_click_conversion/);
  assert.ok(!holds.some((r) => r.conversion_id === first.id));
  const assessment = (
    await ctx.pool.query(
      'SELECT fraud_assessment FROM conversions WHERE id=$1',
      [first.id]
    )
  ).rows[0].fraud_assessment;
  assert.equal(assessment.state, 'clear');
  const invite = (
    await agent
      .post('/publishers/' + f.publisher.id + '/portal')
      .send({ action: 'invite', email: 'partner@fraud.test' })
  ).body;
  const pub = createBrowserAgent(ctx);
  await pub
    .post('/publisher/activate')
    .send({
      token: new URL(invite.link).hash.slice(1),
      password: 'PartnerPassword!',
    })
    .expect(200);
  await pub
    .post('/publisher/login')
    .send({
      publisher_id: f.publisher.id,
      email: 'partner@fraud.test',
      password: 'PartnerPassword!',
    })
    .expect(200);
  assert.ok(
    !(await pub.get('/publisher/conversions')).body.conversions.some(
      (r) => r.id === second.id
    )
  );
  ctx.runtime.integrations.lookup = async () => '8.8.8.8';
  await agent
    .post('/integrations/publishers/' + f.publisher.id)
    .send({
      action: 'save',
      callback_url: 'https://partner.example/?id={conversion_id}',
      method: 'GET',
    })
    .expect(200);
  assert.equal(
    (
      await ctx.pool.query(
        'SELECT conversion_id FROM publisher_callbacks WHERE conversion_id=$1',
        [second.id]
      )
    ).rows.length,
    0
  );
  await agent
    .post('/traffic-reviews/' + second.id)
    .send({
      state: 'released',
      note: 'Advertiser confirmed separate purchases',
    })
    .expect(200);
  assert.ok(
    (await pub.get('/publisher/conversions')).body.conversions.some(
      (r) => r.id === second.id
    )
  );
  assert.equal(
    (
      await ctx.pool.query(
        'SELECT state FROM publisher_callbacks WHERE conversion_id=$1',
        [second.id]
      )
    ).rows[0].state,
    'pending'
  );
  await save({
    hold_score: 25,
    min_latency_seconds: 86400,
    max_conversions_per_click: null,
  });
  const pending = (await convert(click, 'manual-plus-fraud').expect(202)).body
    .conversion;
  await agent
    .post('/conversion-management/decisions')
    .send({
      items: [
        { id: pending.id, decision: 'rejected', reason: 'Unverified order' },
      ],
    })
    .expect(200);
  await agent
    .post('/traffic-reviews/' + pending.id)
    .send({ state: 'released', note: 'Risk signal reviewed' })
    .expect(200);
  assert.ok(
    !(await pub.get('/publisher/conversions')).body.conversions.some(
      (r) => r.id === pending.id
    )
  );
  const priorClickResponse = await request(ctx.app)
    .get(link)
    .set('X-Forwarded-For', '203.0.113.9')
    .set('User-Agent', 'Mozilla/5.0')
    .expect(302);
  const priorClick = new URL(
    priorClickResponse.headers.location
  ).searchParams.get('click');
  data = (
    await agent
      .post('/fraud/blocks')
      .send({ kind: 'ip', value: '203.0.113.9', label: 'Abuse case 42' })
      .expect(201)
  ).body;
  const ipRule = data.blocks.find((r) => r.kind === 'ip');
  const priorConversion = (
    await convert(priorClick, 'ip-rule-added-after-click').expect(202)
  ).body.conversion;
  const ipHold = (await agent.get('/traffic-reviews')).body.items.find(
    (r) => r.conversion_id === priorConversion.id
  );
  assert.equal(ipHold.risk_score, 100);
  assert.match(ipHold.signals, /blocked_ip/);

  assert.equal(ipRule.value, null);
  assert.ok(!JSON.stringify(data).includes('203.0.113.9'));
  assert.ok(!JSON.stringify(data).includes('fingerprint'));
  await agent
    .post('/fraud/blocks')
    .send({
      kind: 'ip',
      value: '::ffff:203.0.113.9',
      label: 'Mapped duplicate',
    })
    .expect(409);
  for (const value of ['203.0.113.0/24', '127.1', 'host.example'])
    await agent
      .post('/fraud/blocks')
      .send({ kind: 'ip', value, label: 'Invalid' })
      .expect(400);
  const blocked = await request(ctx.app)
    .get(link)
    .set('X-Forwarded-For', '203.0.113.9')
    .set('User-Agent', 'Mozilla/5.0')
    .expect(302);
  assert.equal(blocked.headers.location, 'https://fallback.example/');
  const rawAudit = JSON.stringify(
    (
      await ctx.pool.query(
        "SELECT details FROM audit_logs WHERE action='fraud_block_added'"
      )
    ).rows
  );
  assert.ok(!rawAudit.includes('203.0.113.9'));
  await agent.delete('/fraud/blocks/' + ipRule.id).expect(200);
  const unblocked = await request(ctx.app)
    .get(link)
    .set('X-Forwarded-For', '203.0.113.9')
    .set('User-Agent', 'Mozilla/5.0')
    .expect(302);
  assert.notEqual(unblocked.headers.location, 'https://fallback.example/');
  await createOrganization(agent, 'Other agency');
  assert.equal((await agent.get('/fraud/settings')).body.blocks.length, 0);
  assert.equal((await agent.get('/fraud/settings')).body.version, 0);
  await agent.delete('/fraud/blocks/' + source.id).expect(404);
  await agent.get('/fraud/settings').expect('Cache-Control', /no-store/);
  const other = (await agent.get('/organizations/current')).body.organization
    .id;
  await ctx.pool.query(
    "UPDATE subscriptions SET status='suspended' WHERE organization_id=$1",
    [other]
  );
  const current = (await agent.get('/fraud/settings').expect(200)).body;
  await agent
    .patch('/fraud/settings')
    .send({ version: current.version, settings: current.settings })
    .expect(403);
  await agent
    .post('/fraud/blocks')
    .send({ kind: 'source', value: 'inactive', label: 'Blocked write' })
    .expect(403);
  console.log(
    'Fraud controls, evidence, blocking, permissions and tenant isolation passed'
  );
} finally {
  await ctx.close();
}
