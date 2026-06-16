import request from 'supertest';
import {
  createTrackedConversionFixture,
  ingestFinalizedConversion
} from './conversion-scenarios.mjs';

export async function createReportingFixture(context, agent) {
  const fixture = await createTrackedConversionFixture(context, agent, {
    advertiserName: 'Reporting Fixture Advertiser',
    publisherName: 'Reporting Fixture Publisher',
    offerName: 'Reporting Fixture Offer',
    trackingSlug: 'reporting-fixture-offer',
    redirectUrl: 'https://publisher.example/reporting-fixture',
    publisherTier: 'tier_4',
    tierSettings: {
      tier_1: 40,
      tier_2: 55,
      tier_3: 70,
      tier_4: 80
    },
    eventDefinitions: [
      {
        event_code: 'sale',
        event_name: 'Sale',
        advertiser_payout: '10.00'
      },
      {
        event_code: 'lead',
        event_name: 'Lead',
        advertiser_payout: '6.00'
      },
      {
        event_code: 'deposit',
        event_name: 'Deposit',
        advertiser_payout: '12.00'
      }
    ],
    clickQuery: '?sub1=report-click-1'
  });

  const trackingPath = fixture.assignment.tracking_link.tracking_path;

  await request(context.app).get(`${trackingPath}?sub1=report-click-2`).expect(302);
  await request(context.app).get(`${trackingPath}?sub1=report-click-3`).expect(302);

  const clickRows = await context.pool.query(
    `SELECT id, attribution_sub1
     FROM clicks
     ORDER BY created_at ASC, id ASC`,
    []
  );

  const clickBySub1 = Object.fromEntries(
    clickRows.rows.map((row) => [row.attribution_sub1, row.id])
  );

  await context.pool.query(
    `UPDATE clicks
     SET clicked_at = CASE id
           WHEN $1 THEN TIMESTAMPTZ '2026-01-06T10:00:00Z'
           WHEN $2 THEN TIMESTAMPTZ '2026-01-06T12:00:00Z'
           WHEN $3 THEN TIMESTAMPTZ '2026-02-11T09:00:00Z'
         END,
         request_ip_hash = CASE id
           WHEN $1 THEN 'hash-report-1'
           WHEN $2 THEN 'hash-report-1'
           WHEN $3 THEN 'hash-report-2'
         END
     WHERE id IN ($1, $2, $3)`,
    [clickBySub1['report-click-1'], clickBySub1['report-click-2'], clickBySub1['report-click-3']]
  );

  const finalizedA = await ingestFinalizedConversion(context, {
    advertiserId: fixture.advertiser.id,
    eventType: 'sale',
    externalEventId: 'evt-report-final-a',
    clickId: clickBySub1['report-click-1']
  });
  const finalizedB = await ingestFinalizedConversion(context, {
    advertiserId: fixture.advertiser.id,
    eventType: 'lead',
    externalEventId: 'evt-report-final-b',
    clickId: clickBySub1['report-click-1']
  });
  const finalizedC = await ingestFinalizedConversion(context, {
    advertiserId: fixture.advertiser.id,
    eventType: 'deposit',
    externalEventId: 'evt-report-final-c',
    clickId: clickBySub1['report-click-2']
  });
  const finalizedD = await ingestFinalizedConversion(context, {
    advertiserId: fixture.advertiser.id,
    eventType: 'sale',
    externalEventId: 'evt-report-final-d',
    clickId: clickBySub1['report-click-3']
  });

  const rejected = await context.runtime.conversionService.ingestConversion('ingest', {
    advertiserId: fixture.advertiser.id,
    eventType: 'sale',
    externalEventId: 'evt-report-rejected',
    idempotencyKey: null,
    occurredAt: null,
    lookupInputs: {
      click_id: 'clk_missing_report',
      sub1: null,
      sub2: null,
      sub3: null,
      sub4: null,
      sub5: null
    }
  });

  if (rejected.outcome !== 'created' || rejected.conversion.status !== 'rejected') {
    throw new Error('Expected rejected conversion fixture');
  }

  await context.pool.query(
    `UPDATE conversions
     SET received_at = CASE id
           WHEN $1 THEN TIMESTAMPTZ '2026-01-06T13:00:00Z'
           WHEN $2 THEN TIMESTAMPTZ '2026-01-06T13:10:00Z'
           WHEN $3 THEN TIMESTAMPTZ '2026-01-06T13:20:00Z'
           WHEN $4 THEN TIMESTAMPTZ '2026-02-10T08:00:00Z'
           WHEN $5 THEN TIMESTAMPTZ '2026-01-06T14:00:00Z'
         END,
         finalized_at = CASE id
           WHEN $1 THEN TIMESTAMPTZ '2026-01-06T13:00:00Z'
           WHEN $2 THEN TIMESTAMPTZ '2026-01-06T13:10:00Z'
           WHEN $3 THEN TIMESTAMPTZ '2026-01-06T13:20:00Z'
           WHEN $4 THEN TIMESTAMPTZ '2026-02-10T08:00:00Z'
           ELSE finalized_at
         END
     WHERE id IN ($1, $2, $3, $4, $5)`,
    [
      finalizedA.id,
      finalizedB.id,
      finalizedC.id,
      finalizedD.id,
      rejected.conversion.id
    ]
  );

  const createdBatch = await agent.post('/payout-batches');
  if (createdBatch.status !== 201) {
    throw new Error(`Expected payout batch creation, got ${createdBatch.status}`);
  }

  const batchId = createdBatch.body.batch.id;
  await agent.post(`/payout-batches/${batchId}/approve`).expect(200);
  await agent.post(`/payout-batches/${batchId}/export`).expect(200);
  await agent.post(`/payout-batches/${batchId}/reconcile`).expect(200);

  await context.pool.query(
    `UPDATE payout_batches
     SET approved_at = TIMESTAMPTZ '2026-01-07T09:00:00Z',
         exported_at = TIMESTAMPTZ '2026-01-08T09:00:00Z',
         reconciled_at = TIMESTAMPTZ '2026-01-09T09:00:00Z'
     WHERE id = $1`,
    [batchId]
  );

  const payoutRows = await context.pool.query(
    `SELECT id, conversion_id
     FROM payouts
     WHERE batch_id = $1`,
    [batchId]
  );
  const payoutByConversionId = Object.fromEntries(
    payoutRows.rows.map((row) => [row.conversion_id, row.id])
  );

  await agent.post('/payout-adjustments').send({
    payout_id: payoutByConversionId[finalizedA.id],
    adjustment_type: 'positive',
    adjustment_amount: '1.00',
    reason: 'reporting positive adjustment'
  }).expect(201);

  await agent.post('/payout-adjustments').send({
    payout_id: payoutByConversionId[finalizedC.id],
    adjustment_type: 'negative',
    adjustment_amount: '0.50',
    reason: 'reporting negative adjustment'
  }).expect(201);

  await agent.post('/payout-adjustments').send({
    payout_id: payoutByConversionId[finalizedD.id],
    adjustment_type: 'positive',
    adjustment_amount: '2.00',
    reason: 'reporting second positive adjustment'
  }).expect(201);

  return {
    advertiser: fixture.advertiser,
    publisher: fixture.publisher,
    offer: fixture.offer,
    assignment: fixture.assignment,
    clicks: clickBySub1,
    conversions: {
      finalizedA,
      finalizedB,
      finalizedC,
      finalizedD,
      rejected: rejected.conversion
    },
    batchId,
    payoutByConversionId
  };
}
