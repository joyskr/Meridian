import { Router, type Request, type Response } from 'express';
import type { RuntimeConfig } from '../platform/config/env.js';
import type { AuthService, AuthenticatedActor } from '../modules/auth/auth-service.js';
import type { InternalService } from '../modules/internal/internal-service.js';
import {
  buildInternalRequestMetadata,
  type InternalRequestMetadata
} from '../modules/internal/internal-service.js';
import {
  internalOrganizationsQuerySchema,
  internalSearchQuerySchema,
  internalUsersQuerySchema
} from '../modules/internal/internal-schema.js';
import { requireAuthenticatedActor } from '../platform/http/authenticated-session.js';
import { isAppError } from '../platform/http/shared-error.js';
import { parseBody } from '../platform/http/validation.js';

type InternalRouterDependencies = {
  authService: AuthService;
  internalService: InternalService;
  config: RuntimeConfig;
};

export function createInternalRouter({
  authService,
  internalService,
  config
}: InternalRouterDependencies) {
  const router = Router();

  router.get('/internal/search', async (request, response, next) => {
    try {
      const actor = await requirePlatformActor({
        request,
        response,
        authService,
        internalService,
        config,
        action: 'internal.search',
        targetEntityType: 'search',
        targetEntityId: '*'
      });
      const query = parseBody(internalSearchQuerySchema, request.query);
      const result = await internalService.search(
        actor,
        {
          q: query.q,
          entityType: query.entity_type,
          sortBy: query.sort_by,
          sortDirection: query.sort_direction,
          page: query.page,
          pageSize: query.page_size
        },
        createRequestMetadata(request, response, config)
      );

      response.status(200).json(result);
    } catch (error) {
      next(error);
    }
  });

  router.get('/internal/organizations', async (request, response, next) => {
    try {
      const actor = await requirePlatformActor({
        request,
        response,
        authService,
        internalService,
        config,
        action: 'internal.organizations.list',
        targetEntityType: 'organization',
        targetEntityId: '*'
      });
      const query = parseBody(internalOrganizationsQuerySchema, request.query);
      const result = await internalService.listOrganizations(
        actor,
        {
          q: query.q,
          sortBy: query.sort_by,
          sortDirection: query.sort_direction,
          page: query.page,
          pageSize: query.page_size
        },
        createRequestMetadata(request, response, config)
      );

      response.status(200).json(result);
    } catch (error) {
      next(error);
    }
  });

  router.get('/internal/users', async (request, response, next) => {
    try {
      const actor = await requirePlatformActor({
        request,
        response,
        authService,
        internalService,
        config,
        action: 'internal.users.list',
        targetEntityType: 'user',
        targetEntityId: '*'
      });
      const query = parseBody(internalUsersQuerySchema, request.query);
      const result = await internalService.listUsers(
        actor,
        {
          q: query.q,
          sortBy: query.sort_by,
          sortDirection: query.sort_direction,
          page: query.page,
          pageSize: query.page_size
        },
        createRequestMetadata(request, response, config)
      );

      response.status(200).json(result);
    } catch (error) {
      next(error);
    }
  });

  router.get('/internal/organizations/:orgId', async (request, response, next) => {
    await handleDetailRequest(
      request,
      response,
      next,
      {
        authService,
        internalService,
        config,
        action: 'internal.organization.read',
        targetEntityType: 'organization',
        targetEntityId: request.params.orgId
      },
      (actor) =>
        internalService.getOrganization(actor, request.params.orgId, createRequestMetadata(request, response, config))
    );
  });

  router.get('/internal/users/:userId', async (request, response, next) => {
    await handleDetailRequest(
      request,
      response,
      next,
      {
        authService,
        internalService,
        config,
        action: 'internal.user.read',
        targetEntityType: 'user',
        targetEntityId: request.params.userId
      },
      (actor) =>
        internalService.getUser(actor, request.params.userId, createRequestMetadata(request, response, config))
    );
  });

  router.get('/internal/memberships/:membershipId', async (request, response, next) => {
    await handleDetailRequest(
      request,
      response,
      next,
      {
        authService,
        internalService,
        config,
        action: 'internal.membership.read',
        targetEntityType: 'membership',
        targetEntityId: request.params.membershipId
      },
      (actor) =>
        internalService.getMembership(
          actor,
          request.params.membershipId,
          createRequestMetadata(request, response, config)
        )
    );
  });

  router.get('/internal/publishers/:publisherId', async (request, response, next) => {
    await handleDetailRequest(
      request,
      response,
      next,
      {
        authService,
        internalService,
        config,
        action: 'internal.publisher.read',
        targetEntityType: 'publisher',
        targetEntityId: request.params.publisherId
      },
      (actor) =>
        internalService.getPublisher(
          actor,
          request.params.publisherId,
          createRequestMetadata(request, response, config)
        )
    );
  });

  router.get('/internal/advertisers/:advertiserId', async (request, response, next) => {
    await handleDetailRequest(
      request,
      response,
      next,
      {
        authService,
        internalService,
        config,
        action: 'internal.advertiser.read',
        targetEntityType: 'advertiser',
        targetEntityId: request.params.advertiserId
      },
      (actor) =>
        internalService.getAdvertiser(
          actor,
          request.params.advertiserId,
          createRequestMetadata(request, response, config)
        )
    );
  });

  router.get('/internal/offers/:offerId', async (request, response, next) => {
    await handleDetailRequest(
      request,
      response,
      next,
      {
        authService,
        internalService,
        config,
        action: 'internal.offer.read',
        targetEntityType: 'offer',
        targetEntityId: request.params.offerId
      },
      (actor) =>
        internalService.getOffer(actor, request.params.offerId, createRequestMetadata(request, response, config))
    );
  });

  router.get('/internal/offer-assignments/:assignmentId', async (request, response, next) => {
    await handleDetailRequest(
      request,
      response,
      next,
      {
        authService,
        internalService,
        config,
        action: 'internal.offer_assignment.read',
        targetEntityType: 'offer_assignment',
        targetEntityId: request.params.assignmentId
      },
      (actor) =>
        internalService.getOfferAssignment(
          actor,
          request.params.assignmentId,
          createRequestMetadata(request, response, config)
        )
    );
  });

  router.get('/internal/clicks/:clickId', async (request, response, next) => {
    await handleDetailRequest(
      request,
      response,
      next,
      {
        authService,
        internalService,
        config,
        action: 'internal.click.read',
        targetEntityType: 'click',
        targetEntityId: request.params.clickId
      },
      (actor) =>
        internalService.getClick(actor, request.params.clickId, createRequestMetadata(request, response, config))
    );
  });

  router.get('/internal/conversions/:conversionId', async (request, response, next) => {
    await handleDetailRequest(
      request,
      response,
      next,
      {
        authService,
        internalService,
        config,
        action: 'internal.conversion.read',
        targetEntityType: 'conversion',
        targetEntityId: request.params.conversionId
      },
      (actor) =>
        internalService.getConversion(
          actor,
          request.params.conversionId,
          createRequestMetadata(request, response, config)
        )
    );
  });

  router.get('/internal/payouts/:payoutId', async (request, response, next) => {
    await handleDetailRequest(
      request,
      response,
      next,
      {
        authService,
        internalService,
        config,
        action: 'internal.payout.read',
        targetEntityType: 'payout',
        targetEntityId: request.params.payoutId
      },
      (actor) =>
        internalService.getPayout(actor, request.params.payoutId, createRequestMetadata(request, response, config))
    );
  });

  router.get('/internal/payout-batches/:batchId', async (request, response, next) => {
    await handleDetailRequest(
      request,
      response,
      next,
      {
        authService,
        internalService,
        config,
        action: 'internal.payout_batch.read',
        targetEntityType: 'payout_batch',
        targetEntityId: request.params.batchId
      },
      (actor) =>
        internalService.getPayoutBatch(
          actor,
          request.params.batchId,
          createRequestMetadata(request, response, config)
        )
    );
  });

  router.get('/internal/payout-adjustments/:adjustmentId', async (request, response, next) => {
    await handleDetailRequest(
      request,
      response,
      next,
      {
        authService,
        internalService,
        config,
        action: 'internal.payout_adjustment.read',
        targetEntityType: 'payout_adjustment',
        targetEntityId: request.params.adjustmentId
      },
      (actor) =>
        internalService.getPayoutAdjustment(
          actor,
          request.params.adjustmentId,
          createRequestMetadata(request, response, config)
        )
    );
  });

  router.get('/internal/subscriptions/:subscriptionId', async (request, response, next) => {
    await handleDetailRequest(
      request,
      response,
      next,
      {
        authService,
        internalService,
        config,
        action: 'internal.subscription.read',
        targetEntityType: 'subscription',
        targetEntityId: request.params.subscriptionId
      },
      (actor) =>
        internalService.getSubscription(
          actor,
          request.params.subscriptionId,
          createRequestMetadata(request, response, config)
        )
    );
  });

  return router;
}

async function handleDetailRequest(
  request: Request,
  response: Response,
  next: (error?: unknown) => void,
  access: {
    authService: AuthService;
    internalService: InternalService;
    config: RuntimeConfig;
    action: string;
    targetEntityType: string;
    targetEntityId: string;
  },
  handler: (actor: ReturnType<InternalService['requirePlatformActor']>) => Promise<unknown>
) {
  try {
    const actor = await requirePlatformActor({
      request,
      response,
      ...access
    });
    const result = await handler(actor);

    response.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

async function requirePlatformActor(input: {
  request: Request;
  response: Response;
  authService: AuthService;
  internalService: InternalService;
  config: RuntimeConfig;
  action: string;
  targetEntityType: string;
  targetEntityId: string;
}) {
  const requestMetadata = createRequestMetadata(input.request, input.response, input.config);
  let actor: AuthenticatedActor | null = null;

  try {
    actor = await requireAuthenticatedActor(input.request, input.authService, input.config);
  } catch (error) {
    if (isAppError(error) && error.status === 401) {
      await input.internalService
        .auditDeniedAccess({
          action: input.action,
          targetEntityType: input.targetEntityType,
          targetEntityId: input.targetEntityId,
          actor: null,
          request: requestMetadata
        })
        .catch(() => undefined);
    }
    throw error;
  }

  try {
    return input.internalService.requirePlatformActor(actor);
  } catch (error) {
    if (isAppError(error) && error.status === 403) {
      await input.internalService
        .auditDeniedAccess({
          action: input.action,
          targetEntityType: input.targetEntityType,
          targetEntityId: input.targetEntityId,
          actor,
          request: requestMetadata
        })
        .catch(() => undefined);
    }
    throw error;
  }
}

function createRequestMetadata(request: Request, response: Response, config: RuntimeConfig): InternalRequestMetadata {
  return buildInternalRequestMetadata({
    requestId: response.locals.requestId ?? null,
    method: request.method,
    path: request.path,
    query: request.query as Record<string, unknown>,
    ipAddress: request.ip ?? null,
    userAgent: request.header('user-agent') ?? null,
    referer: request.header('referer') ?? null,
    secret: config.sessionSecret
  });
}
