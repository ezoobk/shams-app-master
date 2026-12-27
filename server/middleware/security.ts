import type { Request, Response } from 'express';
import compression from 'compression';
import cors, { type CorsOptions } from 'cors';
import rateLimit from 'express-rate-limit';
import helmet from 'helmet';
import { verifyAuthToken } from './auth';

const PRIVATE_172_REGEX = /^172\.(1[6-9]|2[0-9]|3[0-1])\./;

/**
 * Helmet security headers configured for Vite SPA assets, CORS APIs, and SSE streams.
 */
export function buildHelmetMiddleware() {
  return helmet({
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  });
}

/**
 * Dynamic CORS whitelist honoring `ALLOWED_ORIGINS`, local/LAN hosts, and `.shams.com.ly`.
 */
export function buildCorsMiddleware() {
  const corsOptions: CorsOptions = {
    origin: (origin, callback) => {
      if (!origin || origin === 'null') {
        callback(null, true);
        return;
      }

      const envOrigins = `${process.env.ALLOWED_ORIGINS || ''},${process.env.CORS_ORIGIN || ''}`
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean);

      if (envOrigins.includes(origin)) {
        callback(null, true);
        return;
      }

      try {
        const host = new URL(origin).hostname;
        const isLocalOrLan =
          host === 'localhost' ||
          host === '127.0.0.1' ||
          host.startsWith('192.168.') ||
          host.startsWith('10.') ||
          PRIVATE_172_REGEX.test(host) ||
          host.endsWith('.local') ||
          host.endsWith('.shams.com.ly');

        if (isLocalOrLan) {
          callback(null, true);
          return;
        }
      } catch {
        // Invalid origin URL falls through to denial
      }

      callback(new Error(`CORS Policy: Access denied from origin ${origin}`));
    },
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS'],
    allowedHeaders: [
      'Content-Type',
      'Authorization',
      'X-Requested-With',
      'Accept',
      'Origin',
      'X-Agent-Key',
      'X-Tenant-Slug',
    ],
  };

  return cors(corsOptions);
}

/**
 * Global API rate limiter keying per cryptographically verified JWT user/tenant before IP fallback.
 */
export function buildGlobalRateLimiter() {
  const isProd = process.env.NODE_ENV === 'production';

  return rateLimit({
    windowMs: 60 * 1000,
    max: isProd ? 1000 : 10000,
    standardHeaders: true,
    legacyHeaders: false,
    validate: { keyGeneratorIpFallback: false },
    skip: (req: Request) => {
      const p = (req.originalUrl || req.path).split('?')[0];
      return p === '/api/health' || p === '/api/events' || p === '/api/migration-status';
    },
    keyGenerator: (req: Request) => {
      if (req.user?.id) {
        return `tenant_${req.user.tenantId ?? 'global'}_user_${req.user.id}`;
      }
      const authHeader = req.headers.authorization;
      if (authHeader && authHeader.startsWith('Bearer ')) {
        const verified = verifyAuthToken(authHeader.slice(7).trim());
        if (verified?.id) {
          return `tenant_${verified.tenantId ?? 'global'}_user_${verified.id}`;
        }
      }
      const forwarded = req.headers['x-forwarded-for'];
      const forwardedIp = Array.isArray(forwarded) ? forwarded[0] : forwarded;
      return req.ip || forwardedIp || req.socket.remoteAddress || 'unknown_client';
    },
    message: { success: false, error: 'تم تجاوز الحد المسموح من الطلبات، يرجى المحاولة بعد قليل' },
  });
}

/** What the app itself asks for a signed-in user on every open; nothing here takes a password or a code. */
const OWN_ACCOUNT_PATHS = new Set(['/api/auth/me', '/api/auth/me/nav-preferences', '/api/auth/me/guide-state']);

function isSignedInOwnAccountRequest(req: Request): boolean {
  if (!OWN_ACCOUNT_PATHS.has((req.originalUrl || req.path).split('?')[0])) return false;
  const header = req.headers.authorization;
  return Boolean(header?.startsWith('Bearer ') && verifyAuthToken(header.slice(7).trim())?.id);
}

/**
 * Strict login/auth limiter (`15` attempts per minute by default), counted per address. A signed-in user's
 * own account requests are left to the global per-user limiter, or an office sharing one address would
 * run out just by opening the app.
 */
export function buildAuthRateLimiter() {
  const parsedMax = Number.parseInt(process.env.AUTH_RATE_LIMIT_MAX || '15', 10);
  return rateLimit({
    windowMs: 60 * 1000,
    max: Number.isFinite(parsedMax) && parsedMax > 0 ? parsedMax : 15,
    standardHeaders: true,
    legacyHeaders: false,
    skip: isSignedInOwnAccountRequest,
    message: {
      success: false,
      error: 'تم تجاوز الحد المسموح لمحاولات تسجيل الدخول، يرجى المحاولة بعد دقيقة',
    },
  });
}

/**
 * Strict public tenant registration limiter (5 registrations per 15 minutes per IP by default).
 */
export function buildRegisterRateLimiter() {
  const parsedMax = Number.parseInt(process.env.REGISTER_RATE_LIMIT_MAX || '5', 10);
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: Number.isFinite(parsedMax) && parsedMax > 0 ? parsedMax : 5,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      error: 'تم تجاوز الحد المسموح لمحاولات تسجيل شركة جديدة، يرجى المحاولة بعد 15 دقيقة',
    },
  });
}

/** Password recovery limiter (5 calls per 15 minutes per IP by default). */
export function buildPasswordResetRateLimiter() {
  const parsedMax = Number.parseInt(process.env.PASSWORD_RESET_RATE_LIMIT_MAX || '5', 10);
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: Number.isFinite(parsedMax) && parsedMax > 0 ? parsedMax : 5,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      code: 'PASSWORD_RESET_RATE_LIMITED',
      error: 'تم تجاوز عدد المحاولات المسموح (5 محاولات كل 15 دقيقة). يرجى المحاولة لاحقاً.',
    },
  });
}

/**
 * Onboarding slug availability check rate limiter (30 checks per minute per IP by default).
 */
export function buildSlugCheckRateLimiter() {
  const parsedMax = Number.parseInt(process.env.SLUG_CHECK_RATE_LIMIT_MAX || '30', 10);
  return rateLimit({
    windowMs: 60 * 1000,
    max: Number.isFinite(parsedMax) && parsedMax > 0 ? parsedMax : 30,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      error: 'تم تجاوز الحد المسموح لفحص معرف الشركة، يرجى الانتظار دقيقة واحدة',
    },
  });
}

/**
 * Strict voucher redemption limiter (5 attempts per 15 minutes per IP) protecting against brute-force.
 */
export function buildVoucherRedeemRateLimiter() {
  const parsedMax = Number.parseInt(process.env.VOUCHER_RATE_LIMIT_MAX || '5', 10);
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: Number.isFinite(parsedMax) && parsedMax > 0 ? parsedMax : 5,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      code: 'VOUCHER_RATE_LIMITED',
      error: 'تم تجاوز الحد المسموح لمحاولات تفعيل القسائم (5 محاولات كل 15 دقيقة). يرجى المحاولة لاحقاً.',
    },
  });
}

/**
 * Cloud ingestion rate limiter for local biometric agents (`60` requests per minute per IP by default).
 */
export function buildAgentRateLimiter() {
  const parsedMax = Number.parseInt(process.env.AGENT_RATE_LIMIT_MAX || '60', 10);
  return rateLimit({
    windowMs: 60 * 1000,
    max: Number.isFinite(parsedMax) && parsedMax > 0 ? parsedMax : 60,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      code: 'AGENT_RATE_LIMITED',
      error: 'تم تجاوز حد طلبات وكيل البصمة (60 طلباً في الدقيقة). يرجى الانتظار قليلاً.',
    },
  });
}

/** Pairing codes are short, so guesses are limited (10 tries per 15 minutes per IP by default). */
export function buildAgentPairingRateLimiter() {
  const parsedMax = Number.parseInt(process.env.AGENT_PAIRING_RATE_LIMIT_MAX || '10', 10);
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: Number.isFinite(parsedMax) && parsedMax > 0 ? parsedMax : 10,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      code: 'AGENT_PAIRING_RATE_LIMITED',
      error: 'محاولات ربط كثيرة. انتظر ربع ساعة ثم حاول برمز جديد.',
    },
  });
}

export function buildJobEnqueueRateLimiter() {
  const parsedMax = Number.parseInt(process.env.JOB_ENQUEUE_RATE_LIMIT_MAX || '20', 10);
  return rateLimit({
    windowMs: 60 * 1000,
    max: Number.isFinite(parsedMax) && parsedMax > 0 ? parsedMax : 20,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      code: 'JOB_RATE_LIMITED',
      error: 'تم تجاوز الحد الأقصى لطلبات إنشاء التقارير (20 طلباً في الدقيقة). يرجى الانتظار قليلاً.',
    },
  });
}

export function buildNotificationTestRateLimiter() {
  const parsedMax = Number.parseInt(process.env.NOTIFICATION_TEST_RATE_LIMIT_MAX || '5', 10);
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: Number.isFinite(parsedMax) && parsedMax > 0 ? parsedMax : 5,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      code: 'NOTIFICATION_TEST_RATE_LIMITED',
      error: 'تم تجاوز الحد المسموح لاختبار الإشعارات (5 محاولات كل 15 دقيقة). يرجى الانتظار.',
    },
  });
}

export function buildTwoFactorVerifyRateLimiter() {
  const parsedMax = Number.parseInt(process.env.TWO_FACTOR_RATE_LIMIT_MAX || '5', 10);
  return rateLimit({
    windowMs: 15 * 60 * 1000,
    max: Number.isFinite(parsedMax) && parsedMax > 0 ? parsedMax : 5,
    standardHeaders: true,
    legacyHeaders: false,
    message: {
      success: false,
      code: 'TWO_FACTOR_RATE_LIMITED',
      error: 'تم تجاوز عدد محاولات التحقق بخطوتين المسموحة (5 محاولات كل 15 دقيقة). يرجى المحاولة لاحقاً.',
    },
  });
}

/**
 * HTTP response compression skipping SSE event-stream endpoints so chunks flush immediately.
 */
export function buildCompressionMiddleware() {
  return compression({
    filter: (req: Request, res: Response) => {
      if (req.headers.accept === 'text/event-stream' || req.path === '/api/events') {
        return false;
      }
      return compression.filter(req, res);
    },
  });
}
