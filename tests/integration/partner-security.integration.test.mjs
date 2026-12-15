import assert from 'node:assert/strict';
import { createHash, createHmac, randomUUID } from 'node:crypto';
import request from 'supertest';
import { createAuthTestContext } from '../helpers/auth-test-context.mjs';
import {
  createOrganization,
  createVerifiedUser,
  loginAgent,
  addOrganizationMember,
} from '../helpers/membership-scenarios.mjs';
import { createTrackedConversionFixture } from '../helpers/conversion-scenarios.mjs';
const ctx = await createAuthTestContext({ ENCRYPTION_KEY: 'a1'.repeat(32) });
try {
  await createVerifiedUser(ctx, 'secure@example.test');
  const { agent } = await loginAgent(ctx, 'secure@example.test');
  const { organization } = await createOrganization(agent, 'Secure');
  const f = await createTrackedConversionFixture(ctx, agent);
  const adv = '/integrations/advertisers/' + f.advertiser.id,
    pub = '/integrations/publishers/' + f.publisher.id;
  const input = {
    advertiser_id: f.advertiser.id,
    event_type: 'sale',
    external_event_id: 'event',
    click_id: f.click.id,
  };
  const ingest = '/conversions/ingest';
  const post = () =>
    request(ctx.app).post(ingest).set('X-API-Key', f.key).send(input);
  for (const role of ['manager', 'analyst', 'viewer']) {
    const email = role + '@partner.test';
    await addOrganizationMember(ctx, {
      organizationId: organization.id,
      email,
      role,
    });
    const { agent: user } = await loginAgent(ctx, email);
    await user
      .post('/organizations/select-active')
      .send({ organization_id: organization.id })
      .expect(200);
    await user.post(adv).send({ action: 'revoke' }).expect(403);
    await user.get(pub).expect(role === 'viewer' ? 403 : 200);
    await user
      .post(pub)
      .send({
        action: 'save',
        callback_url: null,
        method: 'GET',
        token: 'hidden',
      })
      .expect(403);
  }
  await agent
    .post(adv)
    .send({
      action: 'settings',
      enabled: true,
      allowed_ips: ['203.0.113.0/24'],
    })
    .expect(200);
  await post().set('X-Forwarded-For', '203.0.113.1').expect(403);
  await agent
    .post(adv)
    .send({
      action: 'settings',
      enabled: true,
      allowed_ips: ['127.0.0.1', '2001:db8::/32'],
    })
    .expect(200);
  const {
    body: { secret },
  } = await agent
    .post(adv)
    .send({ action: 'rotate', mode: 'hmac' })
    .expect(200);
  await post().expect(401);
  assert.ok(
    secret && !JSON.stringify((await agent.get(adv)).body).includes(secret)
  );
  assert.ok(
    !(
      await ctx.pool.query('SELECT credential FROM advertiser_integrations')
    ).rows[0].credential.includes(secret)
  );
  const service = ctx.runtime.integrations;
  service.lookup = async () => '8.8.8.8';
  const calls = [];
  service.send = async (...args) => {
    calls.push(args);
    return calls.length === 2 ? 400 : 204;
  };
  const save = {
    action: 'save',
    callback_url: 'https://partner.example/c?event={event_type}',
    method: 'POST',
    token: 'test-bearer',
  };
  await agent
    .post(pub)
    .send({ ...save, callback_url: 'https://127.0.0.1/test' })
    .expect(400);
  await agent.post(pub).send(save).expect(200);
  await agent.post(pub).send({ action: 'test' }).expect(200);
  assert.equal(calls[0][0].searchParams.get('event'), 'test');
  assert.equal(calls[0][3], save.token);
  const nonce = randomUUID();
  function signed(
    n = nonce,
    ts = Math.floor(Date.now() / 1000),
    path = ingest
  ) {
    const get = path !== ingest,
      body = get ? '' : JSON.stringify(input);
    const mac = createHmac('sha256', secret)
      .update(
        [
          ts,
          n,
          get ? 'GET' : 'POST',
          path,
          createHash('sha256').update(body).digest('hex'),
        ].join('\n')
      )
      .digest('hex');
    return (
      get ? request(ctx.app).get(path) : request(ctx.app).post(path).send(input)
    ).set({ 'X-Timestamp': String(ts), 'X-Nonce': n, 'X-Signature': mac });
  }
  await signed(nonce, 1234567890).expect(401);
  await signed().set('X-Signature', '0'.repeat(64)).expect(401);
  const conversion = await signed().expect(202);
  await signed().expect(401);
  await signed(
    randomUUID(),
    undefined,
    '/goal?' + new URLSearchParams(input)
  ).expect(200);
  await service.drain();
  assert.equal(calls[1][2], 'POST');
  assert.equal(calls[1][3], save.token);
  await agent
    .post(pub)
    .send({ action: 'retry', conversion_id: conversion.body.conversion.id })
    .expect(200);
  await service.drain();
  assert.equal(calls.length, 3);
  assert.equal((await agent.get(pub)).body.logs[0].state, 'delivered');
  await agent
    .patch('/tracking/assignments/' + f.assignment.id)
    .send({
      mode: 'custom',
      method: 'GET',
      callback_url: 'https://other.example/notify?id={conversion_id}',
    })
    .expect(200);
  input.external_event_id = 'custom';
  await signed(randomUUID()).expect(202);
  await service.drain();
  assert.equal(calls[3][0].hostname, 'other.example');
  assert.equal(calls[3][2], 'GET');
  assert.equal(calls[3][3], undefined);
  await agent
    .post(adv)
    .send({ action: 'settings', enabled: false, allowed_ips: [] })
    .expect(200);
  await signed(randomUUID()).expect(401);
  await agent
    .post(adv)
    .send({ action: 'settings', enabled: true, allowed_ips: [] })
    .expect(200);
  await signed(randomUUID()).expect(200);
  await agent.post(adv).send({ action: 'revoke' }).expect(200);
  await signed(randomUUID()).expect(401);
  await createOrganization(agent, 'Separate');
  await agent.get(adv).expect(404);
  await agent.post(pub).send({ action: 'test' }).expect(404);
  console.log('Partner integration checks passed');
} finally {
  await ctx.close();
}
