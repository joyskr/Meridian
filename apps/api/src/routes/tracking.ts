import {reviewQuery,bulkReviewBody} from '../modules/fraud/review-query.js';
import {reportCsv} from '../modules/publishers/reports.js';
import {verifiedCountry} from '../modules/campaigns/engine.js';
import type { TrafficReview } from '../modules/tracking/traffic-review.js';
import { partnerSchema } from '../modules/tracking/integrations.js';
import { z } from 'zod';
import type { Integrations } from '../modules/tracking/integrations.js';
import type { BillingService } from '../modules/billing/billing-service.js';
import { Router } from 'express';
import type { ApprovedAttributionParameters } from '../modules/tracking/tracking-types.js';
import type { RuntimeConfig } from '../platform/config/env.js';
import type { AuthService } from '../modules/auth/auth-service.js';
import type { MembershipService } from '../modules/memberships/membership-service.js';
import type { TrackingService } from '../modules/tracking/tracking-service.js';
import { parseBody } from '../platform/http/validation.js';
import { requireAuthenticatedActor } from '../platform/http/authenticated-session.js';
import { listClicksQuerySchema } from '../modules/tracking/tracking-schema.js';

type TrackingRouterDependencies = {
  authService: AuthService;
  membershipService: MembershipService;
  trackingService: TrackingService;
  trafficReview: TrafficReview;
  integrations: Integrations;
  billingService: BillingService;
  config: RuntimeConfig;
};

export function createTrackingRouter({
  authService,
  membershipService,
  trackingService,
  trafficReview,
  integrations,
  billingService,
  config,
}: TrackingRouterDependencies) {
  const router = Router();

  router.get('/t/:trackingToken', async (request, response, next) => {
    try {
      const result = await trackingService.ingestClick(
        request.params.trackingToken,
        {
          attribution: extractApprovedAttributionParameters(request.query),
          ipAddress: request.ip ?? null,
          userAgent: request.header('user-agent') ?? null,
          referer: request.header('referer') ?? null,
          requestId: response.locals.requestId ?? null,
          country:verifiedCountry(config,request.socket.remoteAddress,config.trustedCountryHeader?request.header(config.trustedCountryHeader):undefined),
        }
      );

      response.redirect(302, result.redirectUrl);
    } catch (error) {
      next(error);
    }
  });

  router.get('/tracking/clicks', async (request, response, next) => {
    try {
      const actor = await requireAuthenticatedActor(
        request,
        authService,
        config
      );
      const organizationActor =
        await membershipService.requireOrganizationActor(actor);
      const query = parseBody(listClicksQuerySchema, request.query);
      const result = await trackingService.listClicks(organizationActor, {
        assignmentId: query.assignment_id,
        offerId: query.offer_id,
        publisherId: query.publisher_id,
        advertiserId: query.advertiser_id,
      });

      response.status(200).json(result);
    } catch (error) {
      next(error);
    }
  });

  router.get('/tracking/clicks/:clickId', async (request, response, next) => {
    try {
      const actor = await requireAuthenticatedActor(
        request,
        authService,
        config
      );
      const organizationActor =
        await membershipService.requireOrganizationActor(actor);
      const result = await trackingService.getClick(
        organizationActor,
        request.params.clickId
      );

      response.status(200).json(result);
    } catch (error) {
      next(error);
    }
  });

  router.get('/tracking/assignments/:id', async (req, res, next) => {
    try {
      const actor = await membershipService.requireOrganizationActor(
        await requireAuthenticatedActor(req, authService, config)
      );
      res.setHeader('Cache-Control', 'private, no-store');
      res.json(await integrations.details(actor, req.params.id));
    } catch (e) {
      next(e);
    }
  });
  router.patch('/tracking/assignments/:id', async (req, res, next) => {
    try {
      const actor = await membershipService.requireOrganizationActor(
        await requireAuthenticatedActor(req, authService, config)
      );
      await billingService.requireOrganizationWriteAccess(actor);
      const body = parseBody(
        z.object({
          mode: z.enum(['custom', 'inherit', 'disabled']).optional(),
          method: z.enum(['GET', 'POST']).default('GET'),
          callback_url: z.string().trim().min(1).max(2048).nullable(),
        }),
        req.body
      );
      res.json(
        await integrations.configure(
          actor,
          req.params.id,
          body.callback_url,
          body.mode,
          body.method
        )
      );
    } catch (e) {
      next(e);
    }
  });
  router.post('/tracking/assignments/:id/simulate', async (req, res, next) => {
    try {
      const actor = await membershipService.requireOrganizationActor(
        await requireAuthenticatedActor(req, authService, config)
      );
      const body = parseBody(
        z.object({
          event_type: z.string().min(1).max(40).optional(),
          attribution: z.record(z.string(), z.string().max(255)),
        }),
        req.body
      );
      res.json(
        await integrations.simulate(
          actor,
          req.params.id,
          body.event_type,
          extractApprovedAttributionParameters(body.attribution)
        )
      );
    } catch (e) {
      next(e);
    }
  });
  for (const kind of ['advertisers', 'publishers'] as const) {
    for (const method of ['get', 'post'] as const) {
      router[method](
        '/integrations/' + kind + '/:id',
        async (req, res, next) => {
          try {
            const actor = await membershipService.requireOrganizationActor(
              await requireAuthenticatedActor(req, authService, config)
            );
            if (method === 'post')
              await billingService.requireOrganizationWriteAccess(actor);
            res
              .set('Cache-Control', 'private, no-store')
              .json(
                await integrations.partner(
                  actor,
                  kind,
                  String(req.params.id),
                  method === 'post'
                    ? parseBody(partnerSchema, req.body)
                    : undefined
                )
              );
          } catch (e) {
            next(e);
          }
        }
      );
    }
  }
  router.get('/traffic-reviews', async (req, res, next) => {
    try {
      const actor = await membershipService.requireOrganizationActor(
        await requireAuthenticatedActor(req, authService, config)
      );
      const q=parseBody(reviewQuery,req.query);
      const result=await trafficReview.list(actor,q.state,q.offset,q);
      res.set('Cache-Control','no-store');
      if(q.format==='csv'){
        const columns=['conversion_id','click_id','external_event_id','publisher','offer','event_type','state','verification_state','signals','risk_score','policy_version','latency_ms','clicks','converted','note','created_at','evidence'];
        const rows=result.items.map(row=>({...row,created_at:new Date(row.created_at).toISOString(),evidence:row.evidence?JSON.stringify(row.evidence):''}));
        res.set('Content-Type','text/csv; charset=utf-8').set('Content-Disposition','attachment; filename="fraud-review-evidence.csv"').send(reportCsv(columns,rows,['risk_score','policy_version','latency_ms','clicks','converted']));
      }else res.json(result);

    } catch (e) {
      next(e);
    }
  });
  router.post('/traffic-reviews/bulk',async(req,res)=>{const actor=await membershipService.requireOrganizationActor(await requireAuthenticatedActor(req,authService,config));await billingService.requireOrganizationWriteAccess(actor);const body=parseBody(bulkReviewBody,req.body);res.json(await trafficReview.decideMany(actor,body.conversion_ids,body.state,body.note));});
  router.post('/traffic-reviews/:id', async (req, res, next) => {
    try {
      const actor = await membershipService.requireOrganizationActor(
        await requireAuthenticatedActor(req, authService, config)
      );
      await billingService.requireOrganizationWriteAccess(actor);
      const body = parseBody(
        z.object({
          state: z.enum(['released', 'excluded']),
          note: z.string().trim().min(1).max(500),
        }),
        req.body
      );
      res.json(
        await trafficReview.decide(actor, req.params.id, body.state, body.note)
      );
    } catch (e) {
      next(e);
    }
  });
  return router;
}

function extractApprovedAttributionParameters(
  query: unknown
): ApprovedAttributionParameters {
  const queryRecord =
    query && typeof query === 'object' && !Array.isArray(query)
      ? (query as Record<string, unknown>)
      : {};

  return {
    sub1: getFirstQueryValue(queryRecord.sub1),
    sub2: getFirstQueryValue(queryRecord.sub2),
    sub3: getFirstQueryValue(queryRecord.sub3),
    sub4: getFirstQueryValue(queryRecord.sub4),
    sub5: getFirstQueryValue(queryRecord.sub5),
    utm_source: getFirstQueryValue(queryRecord.utm_source),
    utm_medium: getFirstQueryValue(queryRecord.utm_medium),
    utm_campaign: getFirstQueryValue(queryRecord.utm_campaign),
    utm_content: getFirstQueryValue(queryRecord.utm_content),
    utm_term: getFirstQueryValue(queryRecord.utm_term),
  };
}

function getFirstQueryValue(value: unknown): string | null {
  if (Array.isArray(value)) {
    return getFirstQueryValue(value[0]);
  }

  if (typeof value !== 'string') {
    return null;
  }

  return value.length > 0 ? value : null;
}
