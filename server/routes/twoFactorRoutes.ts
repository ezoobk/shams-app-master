import bcrypt from 'bcrypt';
import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { isValidUuid, txQuery } from '../db/tenantContext';
import { withTenantTxRoute, wrapAsyncHandler } from '../middleware/routeHelpers';
import { buildTwoFactorVerifyRateLimiter } from '../middleware/security';
import {
  buildOtpAuthUrl,
  decryptTotpSecret,
  encryptTotpSecret,
  generateBackupCodes,
  generateTotpSecret,
  matchAndConsumeBackupCode,
  verifyTotpCode,
} from '../services/auth/totpService';
import {
  handleVerifyTwoFactorChallenge,
  parseBackupHashes,
  type TotpFactorRow,
} from './twoFactorChallengeHandler';

const confirmSchema = z.object({
  totpCode: z.string().trim().min(6).max(16),
});

const disableSchema = z.object({
  password: z.string().min(1, 'كلمة المرور الحالية مطلوبة'),
  code: z.string().trim().min(4, 'رمز التحقق مطلوب'),
});

function toIsoOrNull(val: Date | string | null | undefined): string | null {
  if (!val) return null;
  return val instanceof Date ? val.toISOString() : String(val);
}

export function createTwoFactorRouter(): Router {
  const router = Router();
  const verifyLimiter = buildTwoFactorVerifyRateLimiter();

  router.get(
    '/auth/2fa/status',
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      const tenantId = req.tenantContext?.tenantId ?? null;
      const userId = req.user?.id ?? '';
      if (!tenantId || !isValidUuid(tenantId) || !userId) {
        res.status(400).json({ success: false, error: 'المصادقة الثنائية متاحة لحسابات الشركات فقط.' });
        return;
      }

      const rowRes = await txQuery<TotpFactorRow>(
        'SELECT is_enabled, backup_codes_hashes, verified_at FROM public.user_totp_factors WHERE tenant_id = $1 AND user_id = $2 LIMIT 1',
        [tenantId, userId]
      );
      const row = rowRes.rows[0];
      res.json({
        success: true,
        data: {
          enabled: Boolean(row?.is_enabled),
          backupCodesRemaining: row?.is_enabled ? parseBackupHashes(row.backup_codes_hashes).length : 0,
          verifiedAt: row?.is_enabled ? toIsoOrNull(row.verified_at) : null,
        },
      });
    })
  );

  router.post(
    '/auth/2fa/setup',
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      const tenantId = req.tenantContext?.tenantId ?? null;
      const user = req.user;
      if (!tenantId || !isValidUuid(tenantId) || !user?.id) {
        res.status(400).json({ success: false, error: 'يتطلب إعداد 2FA سياق شركة صالحاً.' });
        return;
      }

      const existing = await txQuery<{ is_enabled: boolean }>(
        'SELECT is_enabled FROM public.user_totp_factors WHERE tenant_id = $1 AND user_id = $2 LIMIT 1',
        [tenantId, user.id]
      );
      if (existing.rows[0]?.is_enabled) {
        res.status(409).json({
          success: false,
          code: 'TWO_FACTOR_ALREADY_ENABLED',
          error: 'التحقق بخطوتين مفعّل بالفعل لهذا الحساب. يرجى تعطيله أولاً لإعادة التعيين.',
        });
        return;
      }

      const manualSecret = generateTotpSecret();
      const encryptedSecret = encryptTotpSecret(manualSecret);

      await txQuery(
        `INSERT INTO public.user_totp_factors (
           tenant_id, user_id, encrypted_totp_secret, is_enabled, last_used_step, backup_codes_hashes, verified_at, updated_at
         )
         VALUES ($1, $2, $3, FALSE, NULL, '[]'::jsonb, NULL, NOW())
         ON CONFLICT (tenant_id, user_id)
         DO UPDATE SET
           encrypted_totp_secret = EXCLUDED.encrypted_totp_secret,
           is_enabled = FALSE,
           last_used_step = NULL,
           backup_codes_hashes = '[]'::jsonb,
           verified_at = NULL,
           updated_at = NOW()`,
        [tenantId, user.id, encryptedSecret]
      );

      const otpauthUrl = buildOtpAuthUrl(`${user.username}@shams`, manualSecret);
      res.json({
        success: true,
        data: { otpauthUrl, manualSecret },
      });
    })
  );

  router.post(
    '/auth/2fa/confirm',
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      const tenantId = req.tenantContext?.tenantId ?? null;
      const userId = req.user?.id ?? '';
      if (!tenantId || !isValidUuid(tenantId) || !userId) {
        res.status(400).json({ success: false, error: 'سياق شركة غير صالح.' });
        return;
      }
      const parsed = confirmSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({ success: false, error: 'يرجى إدخال رمز TOTP مكوّن من 6 أرقام.' });
        return;
      }

      const factorRes = await txQuery<TotpFactorRow>(
        'SELECT * FROM public.user_totp_factors WHERE tenant_id = $1 AND user_id = $2 FOR UPDATE',
        [tenantId, userId]
      );
      const factor = factorRes.rows[0];
      if (!factor) {
        res.status(404).json({ success: false, error: 'لم يتم بدء إعداد التحقق بخطوتين بعد.' });
        return;
      }

      const secret = decryptTotpSecret(factor.encrypted_totp_secret);
      const check = verifyTotpCode(secret, parsed.data.totpCode, null);
      if (!check.valid || check.matchedStep === null) {
        res.status(401).json({
          success: false,
          code: 'INVALID_TOTP_CODE',
          error: 'رمز التحقق غير صحيح أو منتهي الصلاحية.',
        });
        return;
      }

      const { codes, hashes } = generateBackupCodes();
      await txQuery(
        `UPDATE public.user_totp_factors
         SET is_enabled = TRUE,
             last_used_step = $3,
             backup_codes_hashes = $4::jsonb,
             verified_at = NOW(),
             updated_at = NOW()
         WHERE tenant_id = $1 AND user_id = $2`,
        [tenantId, userId, check.matchedStep, JSON.stringify(hashes)]
      );

      res.json({
        success: true,
        data: { enabled: true, backupCodes: codes },
      });
    })
  );

  router.post(
    '/auth/2fa/disable',
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      const tenantId = req.tenantContext?.tenantId ?? null;
      const userId = req.user?.id ?? '';
      if (!tenantId || !isValidUuid(tenantId) || !userId) {
        res.status(400).json({ success: false, error: 'سياق شركة غير صالح.' });
        return;
      }
      const parsed = disableSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          error: parsed.error.issues[0]?.message || 'كلمة المرور ورمز التحقق مطلوبان.',
        });
        return;
      }

      const userRes = await txQuery<{ password_hash: string }>(
        'SELECT password_hash FROM public.users WHERE tenant_id = $1 AND id = $2 LIMIT 1',
        [tenantId, userId]
      );
      const passwordHash = userRes.rows[0]?.password_hash ?? '';
      const pwValid = passwordHash ? await bcrypt.compare(parsed.data.password, passwordHash) : false;
      if (!pwValid) {
        res.status(401).json({ success: false, code: 'INVALID_PASSWORD', error: 'كلمة المرور الحالية غير صحيحة.' });
        return;
      }

      const factorRes = await txQuery<TotpFactorRow>(
        'SELECT * FROM public.user_totp_factors WHERE tenant_id = $1 AND user_id = $2 FOR UPDATE',
        [tenantId, userId]
      );
      const factor = factorRes.rows[0];
      if (!factor || !factor.is_enabled) {
        res.status(400).json({ success: false, error: 'التحقق بخطوتين غير مفعّل أصلاً.' });
        return;
      }

      const cleanCode = parsed.data.code.replace(/\s+/g, '');
      let verified = false;
      if (/^\d{6}$/.test(cleanCode)) {
        const secret = decryptTotpSecret(factor.encrypted_totp_secret);
        const check = verifyTotpCode(
          secret,
          cleanCode,
          factor.last_used_step !== null ? Number(factor.last_used_step) : null
        );
        verified = check.valid;
      } else {
        const backupMatch = matchAndConsumeBackupCode(
          cleanCode,
          parseBackupHashes(factor.backup_codes_hashes)
        );
        verified = backupMatch.matched;
      }

      if (!verified) {
        res.status(401).json({
          success: false,
          code: 'INVALID_TWO_FACTOR_CODE',
          error: 'رمز التوثيق أو كود الاسترداد غير صحيح.',
        });
        return;
      }

      await txQuery('DELETE FROM public.user_totp_factors WHERE tenant_id = $1 AND user_id = $2', [
        tenantId,
        userId,
      ]);

      res.json({ success: true, data: { enabled: false } });
    })
  );

  router.post('/auth/2fa/verify', verifyLimiter, wrapAsyncHandler(handleVerifyTwoFactorChallenge));

  return router;
}
