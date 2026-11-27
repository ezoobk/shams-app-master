import type { Request, Response } from 'express';
import { z } from 'zod';
import { getPool } from '../db/pool';
import { getById } from '../db/repos/collectionRepo';
import { isValidUuid, runInTenantTransaction, txQuery } from '../db/tenantContext';
import { signAuthToken, verifyChallengeToken } from '../middleware/auth';
import {
  decryptTotpSecret,
  matchAndConsumeBackupCode,
  verifyTotpCode,
} from '../services/auth/totpService';
import { stripUserSecrets } from './authRoutes';

export interface TotpFactorRow {
  tenant_id: string;
  user_id: string;
  encrypted_totp_secret: string;
  is_enabled: boolean;
  last_used_step: string | number | null;
  backup_codes_hashes: unknown;
  verified_at: Date | string | null;
}

const verifyChallengeSchema = z.object({
  challengeToken: z.string().trim().min(10),
  code: z.string().trim().min(4).max(32).optional(),
  totpCode: z.string().trim().min(4).max(32).optional(),
  backupCode: z.string().trim().min(4).max(32).optional(),
});

export function parseBackupHashes(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw.filter((item): item is string => typeof item === 'string' && /^[0-9a-f]{64}$/i.test(item));
}

export async function handleVerifyTwoFactorChallenge(req: Request, res: Response): Promise<void> {
  const parsed = verifyChallengeSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ success: false, error: 'بيانات التحقق بخطوتين غير مكتملة.' });
    return;
  }

  const rawCode = (parsed.data.code || parsed.data.totpCode || parsed.data.backupCode || '').trim();
  if (!rawCode) {
    res.status(400).json({ success: false, error: 'يرجى إدخال رمز المصادقة أو كود الاسترداد.' });
    return;
  }

  const challenge = verifyChallengeToken(parsed.data.challengeToken);
  if (!challenge || !challenge.tenantId || !isValidUuid(challenge.tenantId)) {
    res.status(401).json({
      success: false,
      code: 'INVALID_CHALLENGE_TOKEN',
      error: 'رمز تحدي المصادقة الثنائية غير صالح أو منتهي الصلاحية.',
    });
    return;
  }

  const pool = getPool();
  const txResult = await runInTenantTransaction(
    async () => {
      const factorRes = await txQuery<TotpFactorRow>(
        'SELECT * FROM public.user_totp_factors WHERE tenant_id = $1 AND user_id = $2 FOR UPDATE',
        [challenge.tenantId, challenge.id]
      );
      const factor = factorRes.rows[0];
      if (!factor || !factor.is_enabled) {
        return { ok: false as const, code: 'TWO_FACTOR_NOT_ENABLED', msg: 'التحقق بخطوتين غير مفعل.' };
      }

      const clean = rawCode.replace(/\s+/g, '');
      if (/^\d{6}$/.test(clean)) {
        const secret = decryptTotpSecret(factor.encrypted_totp_secret);
        const check = verifyTotpCode(
          secret,
          clean,
          factor.last_used_step !== null ? Number(factor.last_used_step) : null
        );
        if (check.replayRejected) {
          return {
            ok: false as const,
            code: 'TOTP_REPLAY_REJECTED',
            msg: 'تم استخدام هذا الرمز مسبقاً؛ انتظر رمزاً جديداً.',
          };
        }
        if (!check.valid || check.matchedStep === null) {
          return { ok: false as const, code: 'INVALID_TOTP_CODE', msg: 'رمز التحقق غير صحيح.' };
        }
        await txQuery(
          'UPDATE public.user_totp_factors SET last_used_step = $3, updated_at = NOW() WHERE tenant_id = $1 AND user_id = $2',
          [challenge.tenantId, challenge.id, check.matchedStep]
        );
      } else {
        const hashes = parseBackupHashes(factor.backup_codes_hashes);
        const backupMatch = matchAndConsumeBackupCode(clean, hashes);
        if (!backupMatch.matched) {
          return { ok: false as const, code: 'INVALID_BACKUP_CODE', msg: 'كود الاسترداد غير صحيح أو مستخدم مسبقاً.' };
        }
        await txQuery(
          'UPDATE public.user_totp_factors SET backup_codes_hashes = $3::jsonb, updated_at = NOW() WHERE tenant_id = $1 AND user_id = $2',
          [challenge.tenantId, challenge.id, JSON.stringify(backupMatch.remainingHashes)]
        );
      }

      const userMeta = await txQuery<{ uid: string; is_active: boolean; tenant_slug: string | null }>(
        `SELECT u.uid, u.is_active, t.slug AS tenant_slug
         FROM public.users u
         JOIN public.tenants t ON t.id = u.tenant_id
         WHERE u.tenant_id = $1 AND u.id = $2 AND u.is_active = TRUE AND t.status IN ('active', 'trial')
         LIMIT 1`,
        [challenge.tenantId, challenge.id]
      );
      if (userMeta.rows.length === 0) {
        return { ok: false as const, code: 'ACCOUNT_DISABLED', msg: 'الحساب أو الشركة غير نشطة.' };
      }
      const profile = await getById('users', challenge.id);
      return { ok: true as const, profile, meta: userMeta.rows[0] };
    },
    {
      pool,
      context: {
        tenantId: challenge.tenantId,
        isSuperAdmin: false,
        userId: challenge.id,
        role: challenge.role,
      },
    }
  );

  if (!txResult.ok) {
    res.status(401).json({ success: false, code: txResult.code, error: txResult.msg });
    return;
  }

  const baseSafeUser = txResult.profile
    ? stripUserSecrets(txResult.profile)
    : {
        id: challenge.id,
        username: challenge.username,
        displayName: challenge.displayName || challenge.username,
        role: challenge.role,
        permissions: challenge.permissions ?? {},
        isActive: true,
      };

  const safeUser = {
    ...baseSafeUser,
    uid: txResult.meta.uid,
    tenantId: challenge.tenantId,
    tenantSlug: txResult.meta.tenant_slug,
  };

  const sessionToken = signAuthToken({
    id: challenge.id,
    uid: txResult.meta.uid,
    username: challenge.username,
    displayName: challenge.displayName,
    role: challenge.role,
    tenantId: challenge.tenantId,
    permissions: challenge.permissions,
  });

  res.json({
    success: true,
    data: { token: sessionToken, user: safeUser, tenantSlug: txResult.meta.tenant_slug },
    token: sessionToken,
    user: safeUser,
  });
}
