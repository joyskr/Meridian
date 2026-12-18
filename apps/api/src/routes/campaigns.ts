import { z } from 'zod';
import { Router } from 'express';
import type { AppRuntime } from '../app-runtime.js';
import { parseBody } from '../platform/http/validation.js';
import { requireAuthenticatedActor } from '../platform/http/authenticated-session.js';
export function createCampaignRouter({
  campaigns,
  authService,
  membershipService,
  billingService,
  config,
}: Pick<
  AppRuntime,
  | 'campaigns'
  | 'authService'
  | 'membershipService'
  | 'billingService'
  | 'config'
>) {
  const router = Router();
  for (const kind of ['offers', 'assignments'] as const) {
    router.get('/campaign-controls/' + kind + '/:id', async (req, res) => {
      const actor = await membershipService.requireOrganizationActor(
        await requireAuthenticatedActor(req, authService, config)
      );
      res
        .set('Cache-Control', 'private, no-store')
        .json(await campaigns.read(actor, kind, String(req.params.id)));
    });
    router.patch('/campaign-controls/' + kind + '/:id', async (req, res) => {
      const actor = await membershipService.requireOrganizationActor(
        await requireAuthenticatedActor(req, authService, config)
      );
      await billingService.requireOrganizationWriteAccess(actor);
      const body = parseBody(z.record(z.string(), z.unknown()), req.body);
      res.json(await campaigns.save(actor, kind, String(req.params.id), body));
    });
  }
  return router;
}
