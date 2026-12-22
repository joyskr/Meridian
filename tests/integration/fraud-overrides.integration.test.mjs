import assert from 'node:assert/strict';
import request from 'supertest';
import { createAuthTestContext } from '../helpers/auth-test-context.mjs';
import {
  createVerifiedUser,
  loginAgent,
  createOrganization,
  addOrganizationMember,
} from '../helpers/membership-scenarios.mjs';
import { createTrackedConversionFixture } from '../helpers/conversion-scenarios.mjs';
const ctx = await createAuthTestContext();
try {
  await createVerifiedUser(ctx, 'override@example.test');
  const { agent } = await loginAgent(ctx, 'override@example.test');
  const { organization } = await createOrganization(agent, 'Overrides');
  const f = await createTrackedConversionFixture(ctx, agent, {
    redirectUrl: 'https://shop.example/?id={click_id}',
  });
  const pub = '/fraud/overrides/publishers/' + f.publisher.id,
    offer = '/fraud/overrides/offers/' + f.offer.id;
  await agent
    .patch(pub)
    .send({
      version: 0,
      overrides: {
        hold_score: 80,
        block_automated_clicks: true,
        min_latency_seconds: 0,
      },
    })
    .expect(200);
  await agent
    .patch(offer)
    .send({ version: 0, overrides: { hold_score: 90, mode: 'monitor' } })
    .expect(200);
  const effective = (
    await agent.get('/fraud/effective/' + f.assignment.id).expect(200)
  ).body;
  assert.equal(effective.settings.hold_score, 90);
  assert.equal(effective.settings.block_automated_clicks, true);
  assert.equal(effective.settings.min_latency_seconds, 0);
  assert.equal(effective.sources.publisher.version, 1);
  assert.equal(effective.sources.offer.version, 1);
  const response = await request(ctx.app)
    .get(f.assignment.tracking_link.tracking_path)
    .set('User-Agent', 'ExampleBot/1.0')
    .expect(302);
  const click = new URL(response.headers.location).searchParams.get('id');
  const converted = await request(ctx.app)
    .post('/conversions/ingest')
    .set('X-API-Key', f.key)
    .send({
      advertiser_id: f.advertiser.id,
      event_type: 'sale',
      external_event_id: 'monitored',
      click_id: click,
    })
    .expect(202);
  const review = (
    await agent.get('/traffic-reviews?state=watch')
  ).body.items.find((r) => r.conversion_id === converted.body.conversion.id);
  assert.equal(review.evidence.policy_sources.offer.version, 1);
  assert.equal(review.evidence.policy.mode, 'monitor');
  await agent.patch(offer).send({ version: 1, overrides: {} }).expect(200);
  await request(ctx.app)
    .get(f.assignment.tracking_link.tracking_path)
    .set('User-Agent', 'ExampleBot/1.0')
    .expect(404);
  await agent.patch(offer).send({ version: 1, overrides: {} }).expect(409);
  await agent
    .patch(offer)
    .send({ version: 2, overrides: { unknown: 5 } })
    .expect(400);
  await agent
    .patch(pub)
    .send({ version: 1, overrides: { min_latency_seconds: 4000 } })
    .expect(200);
  await agent
    .patch(offer)
    .send({ version: 2, overrides: { max_latency_hours: 1 } })
    .expect(400);
  await agent
    .patch(pub)
    .send({ version: 2, overrides: { min_latency_seconds: 0 } })
    .expect(200);
  await agent
    .patch(offer)
    .send({ version: 2, overrides: { max_latency_hours: 1 } })
    .expect(200);
  const badPub = (
    await agent
      .post('/publishers')
      .send({ name: 'High latency publisher' })
      .expect(201)
  ).body.publisher;
  await agent
    .patch('/fraud/overrides/publishers/' + badPub.id)
    .send({ version: 0, overrides: { min_latency_seconds: 4000 } })
    .expect(200);
  await agent
    .post('/offer-assignments')
    .send({
      offer_id: f.offer.id,
      publisher_id: badPub.id,
      redirect_url: 'https://example.com/',
      payout_overrides: [],
    })
    .expect(400);
  const master = (await agent.get('/fraud/settings')).body;
  await agent
    .patch('/fraud/settings')
    .send({
      version: master.version,
      settings: { ...master.settings, min_latency_seconds: 5000 },
    })
    .expect(400);
  await addOrganizationMember(ctx, {
    organizationId: organization.id,
    email: 'analyst@overrides.test',
    role: 'analyst',
  });
  const { agent: reader } = await loginAgent(ctx, 'analyst@overrides.test');
  await reader
    .post('/organizations/select-active')
    .send({ organization_id: organization.id });
  await reader.get(offer).expect(200);
  await reader.patch(offer).send({ version: 3, overrides: {} }).expect(403);
  await createOrganization(agent, 'Other');
  await agent.get(offer).expect(404);
  await agent.get('/fraud/effective/' + f.assignment.id).expect(404);
  console.log(
    'Policy inheritance, conflict prevention, snapshots and isolation passed'
  );
} finally {
  await ctx.close();
}
