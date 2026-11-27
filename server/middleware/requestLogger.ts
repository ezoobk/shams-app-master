import { AsyncLocalStorage } from 'node:async_hooks';
import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import pino, { type DestinationStream, type Logger } from 'pino';

export interface RequestLogContext {
  requestId: string;
  tenantId: string | null;
  userId: string | null;
  logger: Logger;
}

export interface BuildLoggerOptions {
  level?: string;
  destination?: DestinationStream;
}

const VALID_REQUEST_ID_REGEX = /^[A-Za-z0-9_.:-]{1,64}$/;
const SENSITIVE_QUERY_PARAM_REGEX =
  /([?&](?:ticket|sig|token|key|apikey|api_key)=)[^&#]*/gi;

const REDACT_PATHS = [
  'req.headers.authorization',
  "req.headers['x-agent-key']",
  'req.headers.cookie',
  'headers.authorization',
  "headers['x-agent-key']",
  'headers.cookie',
  'password',
  'token',
  'apiKey',
  'voucherCode',
  'totpCode',
  'backupCode',
  'challengeToken',
  'manualSecret',
  'backupCodes',
  '*.password',
  '*.token',
  '*.apiKey',
  '*.voucherCode',
  '*.totpCode',
  '*.backupCode',
  '*.challengeToken',
  '*.manualSecret',
  '*.backupCodes',
];

const requestLogAls = new AsyncLocalStorage<RequestLogContext>();
let defaultAppLogger: Logger | null = null;

/**
 * Masks sensitive query parameter values (`ticket`, `sig`, `token`, `key`, `apiKey`) before logging URLs.
 */
export function sanitizeUrlForLog(rawUrl: string): string {
  if (!rawUrl) return '/';
  return rawUrl.replace(SENSITIVE_QUERY_PARAM_REGEX, '$1[REDACTED]');
}

/**
 * Builds a production-safe JSON Pino logger with mandatory secret redaction (no `pino-pretty` dependency).
 */
export function buildAppLogger(options: BuildLoggerOptions = {}): Logger {
  const level = (options.level ?? process.env.LOG_LEVEL ?? 'info').trim() || 'info';
  const pinoOpts = {
    level,
    redact: {
      paths: REDACT_PATHS,
      censor: '[REDACTED]',
    },
    formatters: {
      level: (label: string) => ({ level: label }),
    },
    timestamp: pino.stdTimeFunctions.isoTime,
  };
  return options.destination ? pino(pinoOpts, options.destination) : pino(pinoOpts);
}

/**
 * Returns the process-wide default Pino logger singleton (lazy-initialized).
 */
export function getDefaultAppLogger(): Logger {
  if (!defaultAppLogger) {
    defaultAppLogger = buildAppLogger();
  }
  return defaultAppLogger;
}

/**
 * Returns active request-scoped logging context (`request_id`, `tenant_id`, `user_id`, `logger`) when inside HTTP flow.
 */
export function getRequestLogContext(): RequestLogContext | undefined {
  return requestLogAls.getStore();
}

/**
 * Updates `tenantId` and `userId` in the current request's ALS store immediately after authentication succeeds.
 */
export function setRequestAuthIdentity(
  tenantId: string | null | undefined,
  userId: string | null | undefined
): void {
  const ctx = requestLogAls.getStore();
  if (!ctx) return;
  ctx.tenantId = tenantId ? tenantId.trim().toLowerCase() : null;
  ctx.userId = userId ? String(userId).trim() : null;
}

function resolveIncomingRequestId(req: Request): string {
  const raw = req.headers['x-request-id'];
  const candidate = Array.isArray(raw) ? raw[0] : raw;
  if (typeof candidate === 'string') {
    const trimmed = candidate.trim();
    if (VALID_REQUEST_ID_REGEX.test(trimmed)) {
      return trimmed;
    }
  }
  return crypto.randomUUID();
}

/**
 * Binds per-request `request_id` (`X-Request-Id` header + ALS), tracks `tenant_id` post-auth,
 * measures latency (`duration_ms`), and emits one redacted JSON log line per HTTP response.
 */
export function createRequestLoggerMiddleware(logger: Logger) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const startedNs = process.hrtime.bigint();
    const requestId = resolveIncomingRequestId(req);
    const context: RequestLogContext = {
      requestId,
      tenantId: null,
      userId: null,
      logger,
    };

    res.setHeader('X-Request-Id', requestId);

    res.once('finish', () => {
      const elapsedMs =
        Math.round((Number(process.hrtime.bigint() - startedNs) / 1_000_000) * 100) / 100;
      const resolvedTenantId =
        context.tenantId ?? req.tenantContext?.tenantId ?? req.user?.tenantId ?? null;
      const resolvedUserId = context.userId ?? req.user?.id ?? null;

      const payload = {
        request_id: context.requestId,
        tenant_id: resolvedTenantId,
        user_id: resolvedUserId,
        method: req.method,
        url: sanitizeUrlForLog(req.originalUrl || req.url),
        status_code: res.statusCode,
        duration_ms: elapsedMs,
      };

      if (res.statusCode >= 500) {
        logger.error(payload, 'http_request_error');
      } else if (res.statusCode >= 400) {
        logger.warn(payload, 'http_request_rejected');
      } else {
        logger.info(payload, 'http_request');
      }
    });

    requestLogAls.run(context, () => next());
  };
}
