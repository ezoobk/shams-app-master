import bcrypt from 'bcrypt';
import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { getPool } from '../db/pool';
import { withSuperAdminContext, wrapAsyncHandler } from '../middleware/routeHelpers';
import { buildPasswordResetRateLimiter } from '../middleware/security';
import {
  dismissPasswordResetInTx,
  hashPasswordResetToken,
  issuePasswordResetLinkInTx,
  listPasswordResetRequestsInTx,
} from '../services/passwordResetService';

const requestSchema = z.object({
  username: z.string().trim().min(1, 'اسم المستخدم مطلوب').max(120),
  contact: z.string().trim().min(6, 'أدخل رقم هاتف نتواصل معك عليه').max(120),
});

const completeSchema = z.object({
  token: z.string().trim().min(20, 'رابط الاستعادة غير صالح').max(200),
  password: z.string().min(8, 'كلمة المرور يجب أن لا تقل عن 8 أحرف').max(128),
});

const actorOf = (req: Request) => ({
  requestId: typeof req.params.id === 'string' ? req.params.id : '',
  actorUserId: req.user?.id || 'super_admin',
  actorUsername: req.user?.username || 'super_admin',
});

/**
 * Password recovery: public `/api/auth/password-reset/{request,complete}` and the super admin review
 * queue `/api/admin/password-resets*`.
 */
export function createPasswordResetRouter(): Router {
  const router = Router();

  router.post(
    '/auth/password-reset/request',
    buildPasswordResetRateLimiter(),
    wrapAsyncHandler(async (req: Request, res: Response) => {
      const parsed = requestSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({ success: false, error: parsed.error.issues[0]?.message || 'بيانات الطلب غير مكتملة.' });
        return;
      }
      await getPool().query('SELECT public.public_request_password_reset($1, $2)', [
        parsed.data.username,
        parsed.data.contact,
      ]);
      // Same answer whether or not the account exists.
      res.json({ success: true });
    })
  );

  router.post(
    '/auth/password-reset/complete',
    buildPasswordResetRateLimiter(),
    wrapAsyncHandler(async (req: Request, res: Response) => {
      const parsed = completeSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({ success: false, error: parsed.error.issues[0]?.message || 'بيانات غير صالحة.' });
        return;
      }
      const passwordHash = await bcrypt.hash(parsed.data.password, 12);
      const result = await getPool().query<{ username: string | null }>(
        'SELECT public.public_complete_password_reset($1, $2) AS username',
        [hashPasswordResetToken(parsed.data.token), passwordHash]
      );
      const username = result.rows[0]?.username ?? null;
      if (!username) {
        res.status(400).json({
          success: false,
          code: 'RESET_LINK_INVALID',
          error: 'رابط الاستعادة منتهٍ أو مستخدم من قبل. اطلب رابطاً جديداً.',
        });
        return;
      }
      res.json({ success: true, data: { username } });
    })
  );

  router.get(
    '/admin/password-resets',
    ...withSuperAdminContext(async (_req: Request, res: Response) => {
      res.json({ success: true, data: await listPasswordResetRequestsInTx() });
    })
  );

  router.post(
    '/admin/password-resets/:id/issue',
    ...withSuperAdminContext(async (req: Request, res: Response) => {
      res.set('Cache-Control', 'no-store');
      res.json({ success: true, data: await issuePasswordResetLinkInTx(actorOf(req)) });
    })
  );

  router.post(
    '/admin/password-resets/:id/dismiss',
    ...withSuperAdminContext(async (req: Request, res: Response) => {
      await dismissPasswordResetInTx(actorOf(req));
      res.json({ success: true });
    })
  );

  return router;
}
