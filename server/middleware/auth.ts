import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { isValidUuid } from '../db/tenantContext';
import { consumeEventTicket } from '../routes/eventsRoutes';
import type { AuthenticatedUserPayload } from '../types/express';

const DEV_FALLBACK_JWT_SECRET = 'shams-dev-secret-key-change-in-production-2026';
let warnedFallbackSecret = false;

const PUBLIC_PATHS = new Set<string>([
  '/api/auth/login',
  '/api/auth/refresh',
  '/api/auth/register',
  '/api/onboarding/check-slug',
  '/api/plans',
  '/api/health',
  '/api/migration-status',
  '/api/public/branding',
  '/api/storage/signed',
]);

/**
 * Resolves the active JWT signing secret, failing closed in production when unset.
 */
export function getJwtSecret(): string {
  const configured = process.env.JWT_SECRET?.trim();
  if (configured) return configured;
  if (process.env.NODE_ENV === 'production') {
    throw new Error('[FATAL] متغير JWT_SECRET مفقود في بيئة الإنتاج.');
  }
  if (!warnedFallbackSecret) {
    warnedFallbackSecret = true;
    console.warn('[Security] JWT_SECRET not set in environment; using local development secret.');
  }
  return DEV_FALLBACK_JWT_SECRET;
}

/**
 * Signs an authenticated JWT token guaranteed to carry id, username, role, and tenantId.
 */
export function signAuthToken(payload: AuthenticatedUserPayload): string {
  return jwt.sign(
    {
      id: payload.id,
      uid: payload.uid,
      username: payload.username,
      displayName: payload.displayName,
      role: payload.role,
      tenantId: payload.tenantId ?? null,
      permissions: payload.permissions,
    },
    getJwtSecret(),
    { expiresIn: '8h' }
  );
}

/**
 * Cryptographically verifies a Bearer/SSE JWT and normalizes its user payload.
 */
export function verifyAuthToken(token: string): AuthenticatedUserPayload | null {
  try {
    const raw = jwt.verify(token, getJwtSecret());
    if (typeof raw !== 'object' || raw === null) return null;
    const obj = raw as Record<string, unknown>;
    const id = typeof obj.id === 'string' ? obj.id : typeof obj.userId === 'string' ? obj.userId : '';
    const username = typeof obj.username === 'string' ? obj.username : '';
    const role = typeof obj.role === 'string' ? obj.role : '';
    if (!id || !role) return null;

    const tenantIdRaw = obj.tenantId;
    const tenantId =
      typeof tenantIdRaw === 'string' && tenantIdRaw.trim() !== ''
        ? tenantIdRaw.trim().toLowerCase()
        : null;

    return {
      id,
      uid: typeof obj.uid === 'string' ? obj.uid : undefined,
      username,
      displayName: typeof obj.displayName === 'string' ? obj.displayName : undefined,
      role,
      tenantId,
      permissions:
        typeof obj.permissions === 'object' && obj.permissions !== null && !Array.isArray(obj.permissions)
          ? (obj.permissions as Record<string, string[]>)
          : undefined,
      iat: typeof obj.iat === 'number' ? obj.iat : undefined,
      exp: typeof obj.exp === 'number' ? obj.exp : undefined,
    };
  } catch {
    return null;
  }
}

function timingSafeSecretEquals(provided: string, expected: string): boolean {
  const digestA = crypto.createHash('sha256').update(provided).digest();
  const digestB = crypto.createHash('sha256').update(expected).digest();
  return crypto.timingSafeEqual(digestA, digestB);
}

function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const trimmed = header.slice(7).trim();
  return trimmed || null;
}

/**
 * Authentication gate for all `/api/*` endpoints.
 * Enforces strict JWT verification, fail-closed `ZK_AGENT_KEY` + `ZK_AGENT_TENANT_ID` agent auth,
 * and authenticated tenant-scoped SSE token extraction.
 */
export function authMiddleware(req: Request, res: Response, next: NextFunction): void {
  const fullPath = (req.originalUrl || req.path).split('?')[0];

  if (PUBLIC_PATHS.has(fullPath)) {
    next();
    return;
  }

  if (fullPath === '/api/events') {
    const queryTicket = typeof req.query.ticket === 'string' ? req.query.ticket.trim() : '';
    let decoded: AuthenticatedUserPayload | null = null;
    if (queryTicket) {
      decoded = consumeEventTicket(queryTicket);
    } else {
      const bearer = extractBearerToken(req);
      decoded = bearer ? verifyAuthToken(bearer) : null;
    }

    if (!decoded || !isValidUuid(decoded.tenantId)) {
      res.status(401).json({
        success: false,
        error: 'تذكرة البث اللحظي أو رمز التوثيق غير صالح أو منتهي (401 Unauthorized)',
      });
      return;
    }
    req.user = decoded;
    next();
    return;
  }

  if (fullPath.startsWith('/api/agent/')) {
    const headerKey = Array.isArray(req.headers['x-agent-key'])
      ? req.headers['x-agent-key'][0]
      : req.headers['x-agent-key'];
    const queryKey = typeof req.query.apiKey === 'string' ? req.query.apiKey : '';
    const providedKey = (typeof headerKey === 'string' ? headerKey : queryKey).trim();

    const expectedKey = process.env.ZK_AGENT_KEY?.trim() ?? '';
    const configuredTenantId = process.env.ZK_AGENT_TENANT_ID?.trim() ?? '';

    if (
      !expectedKey ||
      !configuredTenantId ||
      !isValidUuid(configuredTenantId) ||
      !providedKey ||
      !timingSafeSecretEquals(providedKey, expectedKey)
    ) {
      res.status(401).json({
        success: false,
        error: 'مفتاح الوكيل أو معرّف المستأجر غير مضبوط أو غير صالح (401 Unauthorized)',
      });
      return;
    }

    req.agentKey = providedKey;
    req.user = {
      id: 'zk-agent',
      username: 'zk-agent',
      displayName: 'ZKTeco Local Agent',
      role: 'agent',
      tenantId: configuredTenantId.toLowerCase(),
    };
    next();
    return;
  }

  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({
      success: false,
      error: 'رمز التوثيق مفقود. يرجى تسجيل الدخول للوصول (401 Unauthorized)',
    });
    return;
  }

  const decoded = verifyAuthToken(token);
  if (!decoded) {
    res.status(401).json({
      success: false,
      error: 'رمز التوثيق غير صالح أو منتهي الصلاحية. يرجى تسجيل الدخول مجدداً',
    });
    return;
  }

  req.user = decoded;
  next();
}
