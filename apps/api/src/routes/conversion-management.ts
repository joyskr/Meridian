import { Router } from 'express';
import type { AppRuntime } from '../app-runtime.js';
import {
  operationsQuery,
  decisionsBody,
  reconciliationBody,
} from '../modules/conversions/operations.js';
import { reportCsv } from '../modules/publishers/reports.js';
import { requireAuthenticatedActor } from '../platform/http/authenticated-session.js';
import { parseBody } from '../platform/http/validation.js';
export function createConversionManagementRouter({
  conversionOperations,
  authService,
  membershipService,
  billingService,
  config,
}: Pick<
  AppRuntime,
  | 'conversionOperations'
  | 'authService'
  | 'membershipService'
  | 'billingService'
  | 'config'
>) {
  const router = Router();
  router.use('/conversion-management', (_req, res, next) => {
    res.set('Cache-Control', 'private, no-store');
    next();
  });
  router.get('/conversion-management', async (req, res) => {
    const actor = await membershipService.requireOrganizationActor(
      await requireAuthenticatedActor(req, authService, config)
    );
    const query = parseBody(operationsQuery, req.query);
    const data = await conversionOperations.list(actor, query);
    if (query.format === 'csv') {
      const columns = [
        'id',
        'external_event_id',
        'click_id',
        'advertiser',
        'offer',
        'publisher',
        'event_type',
        'status',
        'approval_status',
        'verification_state',
        'rejection_reason',
        'received_at',
        'advertiser_payout',
        'publisher_payout',
      ];
      const rows = data.conversions.map((r) => ({
        ...r,
        received_at: new Date(r.received_at).toISOString(),
      }));
      res
        .set('Content-Type', 'text/csv; charset=utf-8')
        .set(
          'Content-Disposition',
          'attachment; filename="agency-conversions.csv"'
        )
        .send(
          reportCsv(columns, rows, ['advertiser_payout', 'publisher_payout'])
        );
    } else res.json(data);
  });
  router.get('/conversion-management/:id/history', async (req, res) => {
    const actor = await membershipService.requireOrganizationActor(
      await requireAuthenticatedActor(req, authService, config)
    );
    res.json(await conversionOperations.history(actor, req.params.id));
  });
  router.post('/conversion-management/decisions', async (req, res) => {
    const actor = await membershipService.requireOrganizationActor(
      await requireAuthenticatedActor(req, authService, config)
    );
    await billingService.requireOrganizationWriteAccess(actor);
    res.json(
      await conversionOperations.decide(
        actor,
        parseBody(decisionsBody, req.body)
      )
    );
  });
  router.post(
    '/conversion-management/reconciliation/preview',
    async (req, res) => {
      const actor = await membershipService.requireOrganizationActor(
        await requireAuthenticatedActor(req, authService, config)
      );
      await billingService.requireOrganizationWriteAccess(actor);
      res.json(
        await conversionOperations.preview(
          actor,
          parseBody(reconciliationBody, req.body)
        )
      );
    }
  );
  return router;
}
