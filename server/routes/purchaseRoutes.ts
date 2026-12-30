import { Router } from 'express';
import { z } from 'zod';
import { withTenantTxRoute } from '../middleware/routeHelpers';
import { assertTablePermissionInTx } from '../middleware/tablePermission';
import { returnPurchaseInTx } from '../services/purchaseReturnService';
import { stockUserName } from './inventoryRoutes';
import { scheduleTenantChangeBroadcast } from './eventsRoutes';

const returnSchema = z.object({
  reason: z.string().trim().max(300).optional().nullable(),
  lines: z
    .array(z.object({ index: z.coerce.number().int().min(0).max(5000), returned: z.coerce.number().min(0).max(100_000_000) }))
    .min(1, 'اختر بنداً واحداً على الأقل')
    .max(500),
});

/** `/api/purchases`, mounted behind the purchases module. Purchases themselves are saved as a collection. */
export function createPurchaseRouter(): Router {
  const router = Router();
  router.post(
    '/:id/return',
    ...withTenantTxRoute(async (req, res) => {
      await assertTablePermissionInTx(req, 'purchase_invoices', 'edit');
      const parsed = returnSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({ success: false, code: 'INVALID_PURCHASE_RETURN', error: parsed.error.issues[0]?.message || 'البيانات غير صالحة.' });
        return;
      }
      const tenantId = req.tenantContext?.tenantId ?? '';
      const data = await returnPurchaseInTx({
        tenantId,
        id: String(req.params.id),
        lines: parsed.data.lines,
        reason: parsed.data.reason ?? '',
        by: stockUserName(req),
      });
      scheduleTenantChangeBroadcast(res, tenantId, 'purchase_invoices');
      if (data.stockChanged) scheduleTenantChangeBroadcast(res, tenantId, 'inventory');
      res.json({ success: true, data: { amount: data.amount } });
    })
  );
  return router;
}
