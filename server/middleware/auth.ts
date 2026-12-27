import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import jwt from 'jsonwebtoken';
import { isSessionRevoked } from '../services/sessionRevocation';
import { isValidUuid } from '../db/tenantContext';
import { consumeEventTicket } from '../routes/eventsRoutes';
import { lookupActiveAgentDeviceByKey } from '../services/agentDeviceService';
import type { AuthenticatedUserPayload } from '../types/express';
import { setRequestAuthIdentity } from './requestLogger';

const DEV_FALLBACK_JWT_SECRET = 'shams-dev-secret-key-change-in-production-2026';
let warnedFallbackSecret = false;

const PUBLIC_PATHS = new Set<string>([
  '/api/auth/login',
  '/api/auth/2fa/verify',
  '/api/auth/refresh',
  '/api/auth/register',
  '/api/auth/password-reset/request',
  '/api/auth/password-reset/complete',
  '/api/onboarding/check-slug',
  '/api/plans',
  '/api/health',
  '/api/migration-status',
  '/api/public/branding',
  '/api/public/showcase',
  '/api/public/purchase-requests',
  '/api/public/agent-pairing/claim',
  '/api/public/agent-installer',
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
      purpose: 'session',
    },
    getJwtSecret(),
    { expiresIn: '8h' }
  );
}

/**
 * Signs a short-lived (5m) single-purpose `2fa_challenge` JWT (never accepted as a session token).
 */
export function signChallengeToken(payload: AuthenticatedUserPayload): string {
  return jwt.sign(
    {
      id: payload.id,
      uid: payload.uid,
      username: payload.username,
      displayName: payload.displayName,
      role: payload.role,
      tenantId: payload.tenantId ?? null,
      permissions: payload.permissions,
      purpose: '2fa_challenge',
    },
    getJwtSecret(),
    { expiresIn: '5m' }
  );
}

function parseVerifiedJwt(
  token: string,
  expectedPurpose: 'session' | '2fa_challenge'
): AuthenticatedUserPayload | null {
  try {
    const raw = jwt.verify(token, getJwtSecret());
    if (typeof raw !== 'object' || raw === null) return null;
    const obj = raw as Record<string, unknown>;
    const tokenPurpose = typeof obj.purpose === 'string' ? obj.purpose : 'session';
    if (expectedPurpose === 'session' && obj.purpose === '2fa_challenge') {
      return null;
    }
    if (expectedPurpose === '2fa_challenge' && tokenPurpose !== '2fa_challenge') {
      return null;
    }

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
      purpose: tokenPurpose === '2fa_challenge' ? '2fa_challenge' : 'session',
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

/**
 * Cryptographically verifies a Bearer/SSE session JWT while rejecting `2fa_challenge` tokens.
 */
export function verifyAuthToken(token: string): AuthenticatedUserPayload | null {
  return parseVerifiedJwt(token, 'session');
}

/**
 * Verifies a short-lived `2fa_challenge` JWT strictly for `POST /api/auth/2fa/verify`.
 */
export function verifyChallengeToken(token: string): AuthenticatedUserPayload | null {
  return parseVerifiedJwt(token, '2fa_challenge');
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

async function authenticateAgentRequest(req: Request, res: Response, next: NextFunction): Promise<void> {
  const headerKey = Array.isArray(req.headers['x-agent-key'])
    ? req.headers['x-agent-key'][0]
    : req.headers['x-agent-key'];
  const queryKey = typeof req.query.apiKey === 'string' ? req.query.apiKey : '';
  const providedKey = (typeof headerKey === 'string' ? headerKey : queryKey).trim();

  if (!providedKey) {
    res.status(401).json({
      success: false,
      code: 'AGENT_KEY_MISSING',
      error: 'مفتاح الوكيل (X-Agent-Key) مطلوب للوصول (401 Unauthorized)',
    });
    return;
  }

  try {
    const matchedDevice = await lookupActiveAgentDeviceByKey(providedKey);
    if (matchedDevice && isValidUuid(matchedDevice.tenantId)) {
      req.agentKey = providedKey;
      req.agentDeviceId = matchedDevice.deviceId;
      req.agentDeviceName = matchedDevice.deviceName;
      req.user = {
        id: `agent:${matchedDevice.deviceId}`,
        username: matchedDevice.deviceName,
        displayName: matchedDevice.deviceName,
        role: 'agent',
        tenantId: matchedDevice.tenantId.toLowerCase(),
      };
      setRequestAuthIdentity(req.user.tenantId, req.user.id);
      next();
      return;
    }

    // Legacy static env key strictly disallowed in production (used only in non-production compatibility checks)
    if (process.env.NODE_ENV !== 'production') {
      const expectedKey = process.env.ZK_AGENT_KEY?.trim() ?? '';
      const configuredTenantId = process.env.ZK_AGENT_TENANT_ID?.trim() ?? '';
      if (
        expectedKey &&
        configuredTenantId &&
        isValidUuid(configuredTenantId) &&
        timingSafeSecretEquals(providedKey, expectedKey)
      ) {
        req.agentKey = providedKey;
        req.user = {
          id: 'zk-agent',
          username: 'zk-agent',
          displayName: 'ZKTeco Local Agent',
          role: 'agent',
          tenantId: configuredTenantId.toLowerCase(),
        };
        setRequestAuthIdentity(req.user.tenantId, req.user.id);
        next();
        return;
      }
    }

    res.status(401).json({
      success: false,
      code: 'AGENT_UNAUTHORIZED',
      error: 'مفتاح الوكيل غير صالح أو تم إلغاء تفعيله (401 Unauthorized)',
    });
  } catch (err) {
    next(err);
  }
}

/**
 * Authentication gate for all `/api/*` endpoints.
 * Enforces strict JWT verification, DB-backed SHA-256 agent auth strictly scoped to `/api/agent/*`,
 * and authenticated tenant-scoped SSE token extraction.
 */
export function authMiddleware(req: Request, res: Response, next: NextFunction): void {
  const fullPath = (req.originalUrl || req.path).split('?')[0];

  if (
    PUBLIC_PATHS.has(fullPath) ||
    /^\/api\/public\/showcase\/[a-z0-9-]{1,80}\/logo$/i.test(fullPath) ||
    (req.method === 'POST' && /^\/api\/public\/purchase-requests\/[0-9a-f-]{36}\/offers$/i.test(fullPath))
  ) {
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
    setRequestAuthIdentity(decoded.tenantId, decoded.id);
    next();
    return;
  }

  if (fullPath.startsWith('/api/agent/')) {
    void authenticateAgentRequest(req, res, next);
    return;
  }

  // Strictly block `X-Agent-Key` or `'agent'` role on any non-agent API route
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({
      success: false,
      error: 'رمز التوثيق مفقود. يرجى تسجيل الدخول للوصول (401 Unauthorized)',
    });
    return;
  }

  if (req.headers['x-agent-key']) {
    res.status(403).json({
      success: false,
      code: 'AGENT_SCOPE_RESTRICTED',
      error: 'غير مصرح: مفتاح وكيل البصمة مخصص لمسارات /api/agent/* فقط (403 Forbidden)',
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

  if (isSessionRevoked(decoded)) {
    res.status(401).json({
      success: false,
      code: 'SESSION_REVOKED',
      error: 'أُوقف هذا الحساب أو جُمّدت الشركة، فانتهت الجلسة. تواصل مع إدارة شركتك.',
    });
    return;
  }

  if (decoded.role === 'agent') {
    res.status(403).json({
      success: false,
      code: 'AGENT_SCOPE_RESTRICTED',
      error: 'غير مصرح: دور الوكيل محصور بنقاط استقبال البصمة /api/agent/* فقط (403 Forbidden)',
    });
    return;
  }

  req.user = decoded;
  setRequestAuthIdentity(decoded.tenantId, decoded.id);
  next();
}
