import { Router } from 'express';
import type { RuntimeConfig } from '../platform/config/env.js';
import type { AuditService } from '../modules/audits/audit-service.js';
import { auditLogsQuerySchema } from '../modules/audits/audit-schema.js';
import type { AuthService } from '../modules/auth/auth-service.js';
import type { MembershipService } from '../modules/memberships/membership-service.js';
import { requireAuthenticatedActor } from '../platform/http/authenticated-session.js';
import { parseBody } from '../platform/http/validation.js';

type AuditsRouterDependencies = {
  authService: AuthService;
  auditService: AuditService;
  membershipService: MembershipService;
  config: RuntimeConfig;
};

export function createAuditsRouter({
  authService,
  auditService,
  membershipService,
  config
}: AuditsRouterDependencies) {
  const router = Router();

  router.get('/audit-logs', async (request, response, next) => {
    try {
      const actor = await requireAuthenticatedActor(request, authService, config);
      const organizationActor = await membershipService.requireOrganizationActor(actor);
      const query = parseBody(auditLogsQuerySchema, request.query);
      const result = await auditService.listAuditLogs(organizationActor, query);

      response.status(200).json(result);
    } catch (error) {
      next(error);
    }
  });

  router.get('/audit-logs/:auditLogId', async (request, response, next) => {
    try {
      const actor = await requireAuthenticatedActor(request, authService, config);
      const organizationActor = await membershipService.requireOrganizationActor(actor);
      const result = await auditService.getAuditLog(organizationActor, request.params.auditLogId);

      response.status(200).json(result);
    } catch (error) {
      next(error);
    }
  });

  return router;
}

