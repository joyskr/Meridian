import { analyticsQuery } from '../modules/fraud/analytics.js';
import { z } from 'zod';
import { overridesSchema } from '../modules/fraud/policy.js';
import { Router } from 'express';
import type { AppRuntime } from '../app-runtime.js';
import { policyBody, blockBody } from '../modules/fraud/management.js';
import { requireAuthenticatedActor } from '../platform/http/authenticated-session.js';
import { parseBody } from '../platform/http/validation.js';
export function createFraudRouter({
  fraud,
  fraudAnalytics,
  authService,
  membershipService,
  billingService,
  config,
}: Pick<
  AppRuntime,
  | 'fraudAnalytics'
  | 'fraud'
  | 'authService'
  | 'membershipService'
  | 'billingService'
  | 'config'
>) {
  const router = Router();
  router.use('/fraud', (_req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    next();
  });
  const actor = async (req: Parameters<typeof requireAuthenticatedActor>[0]) =>
    membershipService.requireOrganizationActor(
      await requireAuthenticatedActor(req, authService, config)
    );
  router.get('/fraud/settings', async (req, res) => {
    res.json(await fraud.read(await actor(req)));
  });
  router.patch('/fraud/settings', async (req, res) => {
    const a = await actor(req);
    await billingService.requireOrganizationWriteAccess(a);
    res.json(await fraud.save(a, parseBody(policyBody, req.body)));
  });
  router.post('/fraud/blocks', async (req, res) => {
    const a = await actor(req);
    await billingService.requireOrganizationWriteAccess(a);
    res.status(201).json(await fraud.add(a, parseBody(blockBody, req.body)));
  });
  router.delete('/fraud/blocks/:id', async (req, res) => {
    const a = await actor(req);
    await billingService.requireOrganizationWriteAccess(a);
    res.json(await fraud.remove(a, String(req.params.id)));
  });
  for (const kind of ['offers', 'publishers'] as const) {
    router.get('/fraud/overrides/' + kind + '/:id', async (req, res) =>
      res.json(
        await fraud.override(await actor(req), kind, String(req.params.id))
      )
    );
    router.patch('/fraud/overrides/' + kind + '/:id', async (req, res) => {
      const a = await actor(req);
      await billingService.requireOrganizationWriteAccess(a);
      res.json(
        await fraud.override(
          a,
          kind,
          String(req.params.id),
          parseBody(
            z
              .object({
                version: z.number().int().min(0),
                overrides: overridesSchema,
              })
              .strict(),
            req.body
          )
        )
      );
    });
  }
  router.get('/fraud/effective/:id', async (req, res) =>
    res.json(await fraud.effective(await actor(req), String(req.params.id)))
  );
  router.get('/fraud/analytics', async (req, res) =>
    res.json(
      await fraudAnalytics.read(
        await actor(req),
        parseBody(analyticsQuery, req.query)
      )
    )
  );
  router.get('/fraud/alerts', async (req, res) =>
    res.json(await fraudAnalytics.alerts(await actor(req)))
  );
  router.post('/fraud/alerts/:id/acknowledge', async (req, res) => {
    const a = await actor(req);
    await billingService.requireOrganizationWriteAccess(a);
    res.json(await fraudAnalytics.acknowledge(a, String(req.params.id)));
  });
  return router;
}
