import {
  createTrackedConversionFixture,
  ingestFinalizedConversion
} from './conversion-scenarios.mjs';

export async function createFinalizedPayoutBatchFixture(context, agent, options = {}) {
  const fixture = await createTrackedConversionFixture(context, agent, {
    advertiserName: options.advertiserName ?? 'Payout Scenario Advertiser',
    publisherName: options.publisherName ?? 'Payout Scenario Publisher',
    offerName: options.offerName ?? 'Payout Scenario Offer',
    trackingSlug: options.trackingSlug ?? 'payout-scenario-offer',
    redirectUrl: options.redirectUrl ?? 'https://publisher.example/payout-scenario',
    publisherTier: options.publisherTier ?? 'tier_4',
    tierSettings:
      options.tierSettings ?? {
        tier_1: 40,
        tier_2: 55,
        tier_3: 70,
        tier_4: 80
      },
    payoutOverrides: options.payoutOverrides ?? []
  });

  const conversionCount = options.conversionCount ?? 1;
  const conversions = [];

  for (let index = 0; index < conversionCount; index += 1) {
    const conversion = await ingestFinalizedConversion(context, {
      advertiserId: fixture.advertiser.id,
      eventType: options.eventType ?? 'sale',
      externalEventId: `${options.externalEventPrefix ?? 'evt-payout-scenario'}-${index + 1}`,
      clickId: fixture.click.id
    });

    conversions.push(conversion);
  }

  const preview = await agent.post('/payout-batches/preview');
  const created = await agent.post('/payout-batches');

  return {
    fixture,
    conversions,
    preview: preview.body.preview,
    batch: created.body.batch
  };
}
