import type { NextFunction, Request, Response } from 'express';
import { createLogger } from '../logging/logger.js';
import type { RuntimeConfig } from '../config/env.js';
import { AppError } from './shared-error.js';
import { readCookie } from './cookies.js';

const securityLogger = createLogger('security');
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

type RateLimitPolicy = {
  scope: 'public_ingest' | 'auth' | 'password_reset';
  code: string;
  message: string;
  key: string;
  max: number;
  windowMs: number;
};

export class FixedWindowLimiter {
  private readonly entries = new Map<string, { count: number; windowStartedAt: number }>();

  constructor(private readonly now: () => number = () => Date.now()) {}

  consume(key: string, max: number, windowMs: number) {
    const entry = this.getActiveEntry(key, windowMs);
    const nextCount = entry.count + 1;

    this.entries.set(key, {
      count: nextCount,
      windowStartedAt: entry.windowStartedAt
    });

    return this.presentResult(nextCount, max, windowMs, entry.windowStartedAt);
  }

  peek(key: string, max: number, windowMs: number) {
    const entry = this.getActiveEntry(key, windowMs);
    return this.presentResult(entry.count, max, windowMs, entry.windowStartedAt);
  }

  reset(key: string) {
    this.entries.delete(key);
  }

  private getActiveEntry(key: string, windowMs: number) {
    const now = this.now();
    const current = this.entries.get(key);

    if (!current || now >= current.windowStartedAt + windowMs) {
      return {
        count: 0,
        windowStartedAt: now
      };
    }

    return current;
  }

  private presentResult(count: number, max: number, windowMs: number, windowStartedAt: number) {
    const now = this.now();
    const windowEndsAt = windowStartedAt + windowMs;
    const retryAfterMs = Math.max(windowEndsAt - now, 0);

    return {
      allowed: count <= max,
      count,
      max,
      retryAfterSeconds: Math.max(Math.ceil(retryAfterMs / 1000), 1),
      resetAt: windowEndsAt
    };
  }
}

export function createSecurityMiddleware(config: RuntimeConfig) {
  const requestLimiter = new FixedWindowLimiter();
  const loginFailureLimiter = new FixedWindowLimiter();

  return function securityMiddleware(request: Request, response: Response, next: NextFunction) {
    try {
      const requestId = getRequestId(response);
      const clientIp = extractClientIp(request);
      const requestLimitPolicy = resolveRequestLimitPolicy(request, config, clientIp);

      if (requestLimitPolicy) {
        const result = requestLimiter.consume(
          requestLimitPolicy.key,
          requestLimitPolicy.max,
          requestLimitPolicy.windowMs
        );

        if (!result.allowed) {
          emitRateLimitLog(request, requestId, clientIp, requestLimitPolicy.scope, result.retryAfterSeconds);
          response.setHeader('Retry-After', String(result.retryAfterSeconds));
          throw new AppError(
            requestLimitPolicy.code,
            'rate_limit',
            requestLimitPolicy.message,
            429,
            {
              scope: requestLimitPolicy.scope,
              retry_after_seconds: result.retryAfterSeconds
            }
          );
        }
      }

      if (isLoginRoute(request)) {
        const loginKey = buildLoginThrottleKey(request, clientIp);
        const result = loginFailureLimiter.peek(
          loginKey,
          config.loginThrottleMaxFailures,
          config.loginThrottleWindowMs
        );

        if (result.count >= config.loginThrottleMaxFailures) {
          emitRateLimitLog(request, requestId, clientIp, 'login', result.retryAfterSeconds);
          response.setHeader('Retry-After', String(result.retryAfterSeconds));
          throw new AppError(
            'login_throttled',
            'rate_limit',
            'Too many failed login attempts. Try again later.',
            429,
            {
              scope: 'login',
              retry_after_seconds: result.retryAfterSeconds
            }
          );
        }

        response.on('finish', () => {
          if (response.statusCode === 401) {
            loginFailureLimiter.consume(
              loginKey,
              config.loginThrottleMaxFailures,
              config.loginThrottleWindowMs
            );
            return;
          }

          if (response.statusCode < 400) {
            loginFailureLimiter.reset(loginKey);
          }
        });
      }

      if (requiresCsrfValidation(request, config) && !hasAllowedBrowserOrigin(request, config)) {
        const failureCategory = describeCsrfFailure(request);
        securityLogger.warn('csrf_validation_failed', {
          request_id: requestId,
          path: request.path,
          method: request.method,
          client_ip: clientIp,
          failure_category: failureCategory
        });
        throw new AppError(
          'csrf_validation_failed',
          'authorization',
          'CSRF validation failed',
          403,
          {
            failure_category: failureCategory
          }
        );
      }

      next();
    } catch (error) {
      next(error);
    }
  };
}

export function extractClientIp(request: Pick<Request, 'ip' | 'headers'>) {
  const forwardedFor = request.headers['x-forwarded-for'];
  const forwardedValue = Array.isArray(forwardedFor) ? forwardedFor[0] : forwardedFor;

  if (typeof forwardedValue === 'string') {
    const [firstAddress] = forwardedValue.split(',');
    const normalized = firstAddress.trim();

    if (normalized.length > 0) {
      return normalized;
    }
  }

  return request.ip ?? 'unknown';
}

export function normalizeEmailForSecurity(value: unknown) {
  if (typeof value !== 'string') {
    return null;
  }

  const normalized = value.trim().toLowerCase();
  return normalized.length > 0 ? normalized : null;
}

export function requiresCsrfValidation(
  request: Pick<Request, 'method' | 'path' | 'headers'>,
  config: Pick<RuntimeConfig, 'sessionCookieName'>
) {
  if (isSafeMethod(request.method) || isCsrfExemptRoute(request)) {
    return false;
  }

  return Boolean(
    readCookie(readHeaderValue(request.headers.cookie) ?? undefined, config.sessionCookieName)
  );
}

export function isCsrfExemptRoute(request: Pick<Request, 'method' | 'path'>) {
  if (isSafeMethod(request.method)) {
    return true;
  }

  return (
    isHealthOrReadinessRoute(request.path) ||
    isPublicIngestRoute(request) ||
    isPublicAuthRoute(request)
  );
}

export function hasAllowedBrowserOrigin(
  request: Pick<Request, 'headers'>,
  config: Pick<RuntimeConfig, 'corsAllowedOrigins'>
) {
  const allowedOrigins = new Set(config.corsAllowedOrigins.map(normalizeOrigin).filter(Boolean));
  const originHeader = normalizeOrigin(readHeaderValue(request.headers.origin));

  if (originHeader) {
    return allowedOrigins.has(originHeader);
  }

  const refererHeader = readHeaderValue(request.headers.referer);
  const refererOrigin = extractOriginFromUrl(refererHeader);

  return Boolean(refererOrigin && allowedOrigins.has(refererOrigin));
}

export function describeCsrfFailure(request: Pick<Request, 'headers'>) {
  const originHeader = normalizeOrigin(readHeaderValue(request.headers.origin));

  if (originHeader) {
    return 'origin_not_allowed';
  }

  const refererOrigin = extractOriginFromUrl(readHeaderValue(request.headers.referer));

  if (refererOrigin) {
    return 'referer_not_allowed';
  }

  return 'origin_missing';
}

function resolveRequestLimitPolicy(
  request: Pick<Request, 'method' | 'path' | 'body'>,
  config: Pick<
    RuntimeConfig,
    | 'publicIngestRateLimitMax'
    | 'publicIngestRateLimitWindowMs'
    | 'authRateLimitMax'
    | 'authRateLimitWindowMs'
    | 'passwordResetThrottleMax'
    | 'passwordResetThrottleWindowMs'
  >,
  clientIp: string
): RateLimitPolicy | null {
  if (isPublicIngestRoute(request)) {
    const routeFamily = request.path.startsWith('/t/') ? '/t/*' : request.path;

    return {
      scope: 'public_ingest',
      code: 'public_rate_limit_exceeded',
      message: 'Public ingest rate limit exceeded',
      key: `public_ingest:${routeFamily}:${clientIp}`,
      max: config.publicIngestRateLimitMax,
      windowMs: config.publicIngestRateLimitWindowMs
    };
  }

  if (isPasswordResetRequestRoute(request)) {
    const email = normalizeEmailForSecurity((request.body as Record<string, unknown> | undefined)?.email);

    return {
      scope: 'password_reset',
      code: 'password_reset_throttled',
      message: 'Too many password reset requests. Try again later.',
      key: `password_reset:${clientIp}:${email ?? 'unknown'}`,
      max: config.passwordResetThrottleMax,
      windowMs: config.passwordResetThrottleWindowMs
    };
  }

  if (isAuthRateLimitedRoute(request)) {
    return {
      scope: 'auth',
      code: 'auth_rate_limit_exceeded',
      message: 'Authentication rate limit exceeded',
      key: `auth:${request.path}:${clientIp}`,
      max: config.authRateLimitMax,
      windowMs: config.authRateLimitWindowMs
    };
  }

  return null;
}

function buildLoginThrottleKey(
  request: Pick<Request, 'body'>,
  clientIp: string
) {
  const email = normalizeEmailForSecurity((request.body as Record<string, unknown> | undefined)?.email);
  return `login:${clientIp}:${email ?? 'unknown'}`;
}

function emitRateLimitLog(
  request: Pick<Request, 'method' | 'path'>,
  requestId: string | null,
  clientIp: string,
  scope: string,
  retryAfterSeconds: number
) {
  securityLogger.warn('rate_limit_triggered', {
    request_id: requestId,
    path: request.path,
    method: request.method,
    client_ip: clientIp,
    scope,
    retry_after_seconds: retryAfterSeconds
  });
}

function isSafeMethod(method: string) {
  return SAFE_METHODS.has(method.toUpperCase());
}

function isHealthOrReadinessRoute(path: string) {
  return path === '/health' || path === '/ready';
}

function isPublicIngestRoute(request: Pick<Request, 'method' | 'path'>) {
  if (request.method === 'POST' && request.path === '/conversions/ingest') {
    return true;
  }

  if (request.method === 'GET' && (request.path === '/gpixel' || request.path === '/goal')) {
    return true;
  }

  return request.method === 'GET' && request.path.startsWith('/t/');
}

function isPublicAuthRoute(request: Pick<Request, 'method' | 'path'>) {
  if (request.method !== 'POST') {
    return false;
  }

  return (
    request.path === '/auth/signup' ||
    request.path === '/auth/login' ||
    request.path === '/auth/verify-email' ||
    request.path === '/auth/password-reset/request' ||
    request.path === '/auth/password-reset/reset'
  );
}

function isAuthRateLimitedRoute(request: Pick<Request, 'method' | 'path'>) {
  if (request.method !== 'POST') {
    return false;
  }

  return (
    request.path === '/auth/signup' ||
    request.path === '/auth/login' ||
    request.path === '/auth/password-reset/request' ||
    request.path === '/auth/password-reset/reset'
  );
}

function isPasswordResetRequestRoute(request: Pick<Request, 'method' | 'path'>) {
  return request.method === 'POST' && request.path === '/auth/password-reset/request';
}

function isLoginRoute(request: Pick<Request, 'method' | 'path'>) {
  return request.method === 'POST' && request.path === '/auth/login';
}

function extractOriginFromUrl(value: string | null) {
  if (!value) {
    return null;
  }

  try {
    return normalizeOrigin(new URL(value).origin);
  } catch {
    return null;
  }
}

function normalizeOrigin(value: string | null) {
  if (!value) {
    return null;
  }

  const normalized = value.trim().replace(/\/+$/, '');
  return normalized.length > 0 ? normalized : null;
}

function readHeaderValue(value: string | string[] | undefined) {
  if (Array.isArray(value)) {
    return value[0] ?? null;
  }

  return value ?? null;
}

function getRequestId(response: Pick<Response, 'locals'>) {
  return typeof response.locals.requestId === 'string' ? response.locals.requestId : null;
}
