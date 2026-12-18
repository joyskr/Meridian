import { z } from 'zod';

const envSchema = z.object({
  RESEND_API_KEY:z.string().optional(),
  PUBLISHER_EMAIL_FROM:z.string().optional(),
  ENCRYPTION_KEY: z
    .string()
    .regex(/^[0-9a-fA-F]{64}$/)
    .optional(),
  TRUSTED_COUNTRY_HEADER:z.string().regex(/^[a-zA-Z0-9-]+$/).optional(),
  TRUSTED_PROXY_CIDRS: z.string().default(''),
  API_PORT: z.coerce.number().int().positive().default(3001),
  PORT: z.coerce.number().int().positive().optional(),
  WEB_ORIGIN: z.string().min(1).default('http://localhost:3000'),
  CORS_ALLOWED_ORIGINS: z.string().optional(),
  APP_ENV: z.string().optional(),
  ENABLE_DEBUG_EMAIL_LINKS: z.string().optional(),
  DEBUG_EMAIL_ALLOWLIST: z.string().optional(),
  PLATFORM_ADMIN_EMAILS: z.string().optional(),
  DATABASE_URL: z
    .string()
    .min(1)
    .default('postgresql://user:password@localhost:5432/meridian'),
  SESSION_SECRET: z.string().min(16).default('replace-in-runtime'),
  SESSION_COOKIE_NAME: z.string().min(1).default('meridian_session'),
  SESSION_TTL_HOURS: z.coerce
    .number()
    .int()
    .positive()
    .default(24 * 7),
  EMAIL_VERIFICATION_TTL_HOURS: z.coerce.number().int().positive().default(24),
  PASSWORD_RESET_TTL_MINUTES: z.coerce.number().int().positive().default(30),
  PUBLIC_INGEST_RATE_LIMIT_WINDOW_SECONDS: z.coerce
    .number()
    .int()
    .positive()
    .default(60),
  PUBLIC_INGEST_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(120),
  AUTH_RATE_LIMIT_WINDOW_SECONDS: z.coerce
    .number()
    .int()
    .positive()
    .default(60),
  AUTH_RATE_LIMIT_MAX: z.coerce.number().int().positive().default(20),
  LOGIN_THROTTLE_WINDOW_SECONDS: z.coerce
    .number()
    .int()
    .positive()
    .default(900),
  LOGIN_THROTTLE_MAX_FAILURES: z.coerce.number().int().positive().default(5),
  PASSWORD_RESET_THROTTLE_WINDOW_SECONDS: z.coerce
    .number()
    .int()
    .positive()
    .default(900),
  PASSWORD_RESET_THROTTLE_MAX: z.coerce.number().int().positive().default(5),
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
});

export type RuntimeConfig = {
  resendKey?:string;
  publisherFrom?:string;
  encryptionKey?: string;
  trustedProxies: string[];
  trustedCountryHeader?:string;
  apiPort: number;
  webOrigin: string;
  corsAllowedOrigins: string[];
  debugSignupEmails: string[];
  platformAdminEmails: string[];
  databaseUrl: string;
  sessionSecret: string;
  sessionCookieName: string;
  sessionTtlHours: number;
  emailVerificationTtlHours: number;
  passwordResetTtlMinutes: number;
  publicIngestRateLimitWindowMs: number;
  publicIngestRateLimitMax: number;
  authRateLimitWindowMs: number;
  authRateLimitMax: number;
  loginThrottleWindowMs: number;
  loginThrottleMaxFailures: number;
  passwordResetThrottleWindowMs: number;
  passwordResetThrottleMax: number;
  nodeEnv: 'development' | 'test' | 'production';
};

export function readRuntimeConfig(
  overrides: Partial<Record<keyof z.infer<typeof envSchema>, unknown>> = {}
) {
  const parsed = envSchema.parse({
    ...process.env,
    ...overrides,
  });
  const corsAllowedOrigins = parseOriginList(
    parsed.CORS_ALLOWED_ORIGINS ?? parsed.WEB_ORIGIN
  );
  const platformAdminEmails = parseEmailList(
    parsed.PLATFORM_ADMIN_EMAILS ?? ''
  );
  const apiPort = parsed.PORT ?? parsed.API_PORT;

  return {
    resendKey:parsed.RESEND_API_KEY, publisherFrom:parsed.PUBLISHER_EMAIL_FROM,
    encryptionKey: parsed.ENCRYPTION_KEY,
    trustedCountryHeader:parsed.TRUSTED_COUNTRY_HEADER?.toLowerCase(),
    trustedProxies: parseOriginList(parsed.TRUSTED_PROXY_CIDRS),
    apiPort,
    webOrigin: parsed.WEB_ORIGIN,
    corsAllowedOrigins,
    debugSignupEmails:
      parsed.APP_ENV === 'staging' && parsed.ENABLE_DEBUG_EMAIL_LINKS === 'true'
        ? parseEmailList(parsed.DEBUG_EMAIL_ALLOWLIST ?? '').filter(
            (email) => !platformAdminEmails.includes(email)
          )
        : [],
    platformAdminEmails,
    databaseUrl: parsed.DATABASE_URL,
    sessionSecret: parsed.SESSION_SECRET,
    sessionCookieName: parsed.SESSION_COOKIE_NAME,
    sessionTtlHours: parsed.SESSION_TTL_HOURS,
    emailVerificationTtlHours: parsed.EMAIL_VERIFICATION_TTL_HOURS,
    passwordResetTtlMinutes: parsed.PASSWORD_RESET_TTL_MINUTES,
    publicIngestRateLimitWindowMs:
      parsed.PUBLIC_INGEST_RATE_LIMIT_WINDOW_SECONDS * 1000,
    publicIngestRateLimitMax: parsed.PUBLIC_INGEST_RATE_LIMIT_MAX,
    authRateLimitWindowMs: parsed.AUTH_RATE_LIMIT_WINDOW_SECONDS * 1000,
    authRateLimitMax: parsed.AUTH_RATE_LIMIT_MAX,
    loginThrottleWindowMs: parsed.LOGIN_THROTTLE_WINDOW_SECONDS * 1000,
    loginThrottleMaxFailures: parsed.LOGIN_THROTTLE_MAX_FAILURES,
    passwordResetThrottleWindowMs:
      parsed.PASSWORD_RESET_THROTTLE_WINDOW_SECONDS * 1000,
    passwordResetThrottleMax: parsed.PASSWORD_RESET_THROTTLE_MAX,
    nodeEnv: parsed.NODE_ENV,
  } satisfies RuntimeConfig;
}

function parseOriginList(value: string) {
  return [
    ...new Set(
      value
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean)
    ),
  ];
}

function parseEmailList(value: string) {
  return [
    ...new Set(
      value
        .split(',')
        .map((email) => email.trim().toLowerCase())
        .filter(Boolean)
    ),
  ];
}
