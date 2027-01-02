import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { canSeeCosts } from '../../src/config/tablePermissions';
import { MAX_BATCH_QTY } from '../../src/config/productionBatch';
import { withTenantTxRoute } from '../middleware/routeHelpers';
import { assertTablePermissionInTx, currentUserInTx } from '../middleware/tablePermission';
import { issueWorkOrdersInTx } from '../services/workOrderIssue';
import { scheduleTenantChangeBroadcast } from './eventsRoutes';

const issueSchema = z.object({
  lines: z
    .array(
      z.object({
        item: z.record(z.string(), z.unknown()),
        qty: z.number().int('الكمية يجب أن تكون عدداً صحيحاً').min(1, 'الكمية يجب أن تكون 1 فأكثر').max(MAX_BATCH_QTY),
        mode: z.enum(['unit', 'batch']),
      })
    )
    .min(1, 'لا توجد أصناف لإصدارها.')
    .max(99),
  customerName: z.string().trim().max(300).optional().nullable(),
  notes: z.string().trim().max(1000).optional().nullable(),
  proformaId: z.string().trim().max(200).optional().nullable(),
});

/** `/api/work-orders/*`, mounted behind the work orders module. */
export function createWorkOrderRouter(): Router {
  const router = Router();
  router.post(
    '/issue',
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      await assertTablePermissionInTx(req, 'work_orders', 'create');
      const parsed = issueSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({
          success: false,
          code: 'INVALID_ISSUE',
          error: parsed.error.issues[0]?.message || 'بيانات الإصدار غير صالحة.',
        });
        return;
      }
      const result = await issueWorkOrdersInTx(parsed.data, canSeeCosts(await currentUserInTx(req)));
      scheduleTenantChangeBroadcast(res, req.tenantContext?.tenantId ?? '', 'work_orders');
      res.status(201).json({ success: true, data: result });
    })
  );
  return router;
}
