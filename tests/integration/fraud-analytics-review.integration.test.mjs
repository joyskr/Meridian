import assert from 'node:assert/strict';
import request from 'supertest';
import { createAuthTestContext } from '../helpers/auth-test-context.mjs';
import {
  createVerifiedUser,
  loginAgent,
  createOrganization,
  addOrganizationMember,
} from '../helpers/membership-scenarios.mjs';
import {
  createTrackedConversionFixture,
  ingestFinalizedConversion,
} from '../helpers/conversion-scenarios.mjs';
const ctx = await createAuthTestContext({ PUBLIC_INGEST_RATE_LIMIT_MAX: 1000 });
try {
  await createVerifiedUser(ctx, 'analytics@example.test');
  const { agent } = await loginAgent(ctx, 'analytics@example.test');
  const { organization } = await createOrganization(agent, 'Risk analytics');
  const f = await createTrackedConversionFixture(ctx, agent, {
    publisherName: '=Risk publisher',
    redirectUrl: 'https://shop.example/?id={click_id}',
  });
  const response = await request(ctx.app)
      .get(f.assignment.tracking_link.tracking_path + '?utm_source=mail')
      .set('User-Agent', 'ExampleBot/1.0')
      .expect(302),
    click = new URL(response.headers.location).searchParams.get('id');
  const conversions = [];
  for (let n = 0; n < 26; n++)
    conversions.push(
      await ingestFinalizedConversion(ctx, {
        advertiserId: f.advertiser.id,
        clickId: click,
        eventType: 'sale',
        externalEventId: 'risk-' + n,
      })
    );
  const selected = await agent
    .get(
      '/traffic-reviews?signal=automated_client&min_score=70&publisher_id=' +
        f.publisher.id +
        '&offer_id=' +
        f.offer.id +
        '&q=risk-0'
    )
    .expect(200);
  assert.equal(selected.body.items.length, 1);
  assert.equal(selected.body.items[0].conversion_id, conversions[0].id);
  const csv = await agent
    .get('/traffic-reviews?format=csv&signal=automated_client')
    .expect(200);
  assert.match(csv.text, /'=Risk publisher/);
  assert.match(csv.text, /policy_sources/);
  assert.ok(!csv.text.includes('fraud_ip_hash'));
  await agent.get('/traffic-reviews?from=2026-02-30').expect(400);
  await agent.get('/traffic-reviews?state=clicks&min_score=80').expect(400);
  const analytics = (await agent.get('/fraud/analytics?days=7').expect(200))
    .body;
  assert.equal(analytics.summary.finalized, 26);
  assert.equal(analytics.summary.pending, 26);
  assert.equal(analytics.publishers[0].flagged_rate, 100);
  assert.equal(analytics.sources[0].id, 'mail');
  assert.equal(analytics.trend.length, 1);
  assert.equal(
    (await agent.get('/fraud/analytics?publisher_id=not-own')).body.summary
      .finalized,
    0
  );
  await agent.get('/fraud/analytics?days=8').expect(400);
  const alerts = (await agent.get('/fraud/alerts').expect(200)).body;
  assert.ok(alerts.alerts.some((v) => v.kind === 'review_backlog'));
  assert.ok(alerts.alerts.some((v) => v.kind === 'review_burst'));
  const alert = alerts.alerts.find((v) => v.kind === 'review_backlog');
  const ack = await agent
    .post('/fraud/alerts/' + encodeURIComponent(alert.id) + '/acknowledge')
    .expect(200);
  assert.ok(ack.body.alerts.find((v) => v.id === alert.id).acknowledged_at);
  await agent
    .post('/fraud/alerts/' + encodeURIComponent(alert.id) + '/acknowledge')
    .expect(200);
  assert.equal(
    Number(
      (
        await ctx.pool.query(
          "SELECT COUNT(*) AS count FROM audit_logs WHERE action='fraud_alert_acknowledged'"
        )
      ).rows[0].count
    ),
    1
  );
  const bulk = (ids, state = 'released') =>
    agent
      .post('/traffic-reviews/bulk')
      .send({
        conversion_ids: ids,
        state,
        note: 'Orders checked against advertiser evidence',
      });
  await bulk([conversions[0].id, conversions[1].id]).expect(200);
  await bulk([conversions[2].id, conversions[0].id], 'excluded').expect(409);
  assert.equal(
    (await agent.get('/traffic-reviews?q=risk-2')).body.items[0].state,
    'pending'
  );
  await bulk([conversions[2].id, conversions[2].id]).expect(400);
  await bulk([conversions[2].id, conversions[3].id], 'excluded').expect(200);
  const quality = (await agent.get('/fraud/analytics')).body.publishers[0];
  assert.equal(quality.excluded, 2);
  assert.equal(quality.pending, 22);
  await addOrganizationMember(ctx, {
    organizationId: organization.id,
    email: 'analyst@risk-analytics.test',
    role: 'analyst',
  });
  const { agent: reader } = await loginAgent(
    ctx,
    'analyst@risk-analytics.test'
  );
  await reader
    .post('/organizations/select-active')
    .send({ organization_id: organization.id });
  await reader.get('/fraud/analytics').expect(200);
  await reader
    .post('/traffic-reviews/bulk')
    .send({
      conversion_ids: [conversions[4].id],
      state: 'released',
      note: 'Denied',
    })
    .expect(403);
  await reader
    .post('/fraud/alerts/' + encodeURIComponent(alert.id) + '/acknowledge')
    .expect(403);
  await createOrganization(agent, 'Other');
  assert.equal((await agent.get('/fraud/alerts')).body.unread, 0);
  assert.equal((await agent.get('/fraud/analytics')).body.summary.finalized, 0);
  await bulk([conversions[4].id]).expect(409);
  console.log(
    'Risk analytics, alerts, CSV evidence, atomic bulk decisions and isolation passed'
  );
} finally {
  await ctx.close();
}
