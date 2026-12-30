import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { CalculateInvoiceSchema } from '../schemas/serviceSchemas';
import { calculateInvoiceTotals, numberToArabicWords } from '../services/invoiceService';
import { withTenantTxRoute } from '../middleware/routeHelpers';
import { hasPagePermission } from '../middleware/pagePermission';
import { requireFeature } from '../middleware/quotaGuard';
import { returnInvoiceInTx } from '../services/salesReturnService';
import { scheduleTenantChangeBroadcast } from './eventsRoutes';

const ReturnRequestSchema = z.object({
  mode: z.enum(['credit', 'refund']).optional().nullable(),
});

const TafqeetRequestSchema = z.object({
  amount: z.coerce.number(),
});

export function createInvoiceRouter(): Router {
  const router = Router();

  router.post('/calculate', (req: Request, res: Response) => {
    const parseResult = CalculateInvoiceSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({
        success: false,
        error: 'بيانات غير صالحة',
        details: parseResult.error.format(),
      });
    }

    const { items, discountType, discountValue } = parseResult.data;
    const result = calculateInvoiceTotals({
      items,
      discountType,
      discountValue,
    });

    return res.json({ success: true, data: result });
  });

  router.post('/tafqeet', (req: Request, res: Response) => {
    const parseResult = TafqeetRequestSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({
        success: false,
        error: 'بيانات غير صالحة',
        details: parseResult.error.format(),
      });
    }

    const { amount } = parseResult.data;
    const tafqeet = numberToArabicWords(amount);

    return res.json({ success: true, data: { amount, tafqeet } });
  });

  // Sales return (استرجاع) of a final invoice: `invoices.return`, or `pos.return` for quick-sale invoices.
  router.post(
    '/:id/return',
    requireFeature('sales_returns'),
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      const parsed = ReturnRequestSchema.safeParse(req.body ?? {});
      if (!parsed.success) {
        res.status(400).json({ success: false, error: 'بيانات الاسترجاع غير صالحة.' });
        return;
      }
      const user = req.user;
      const canReturnInvoices = hasPagePermission(user, 'invoices', 'return');
      const canReturnQuickSales = hasPagePermission(user, 'pos', 'return');
      if (!canReturnInvoices && !canReturnQuickSales) {
        res.status(403).json({ success: false, code: 'PERMISSION_DENIED', error: 'ليس لديك صلاحية الاسترجاع.' });
        return;
      }
      const tenantId = req.tenantContext?.tenantId ?? '';
      const result = await returnInvoiceInTx({
        tenantId,
        invoiceId: String(req.params.id ?? ''),
        mode: parsed.data.mode ?? null,
        user: { id: String(user?.id ?? ''), name: user?.displayName || user?.username || String(user?.id ?? '') },
        canReturnInvoices,
        canReturnQuickSales,
      });
      for (const table of ['invoices', 'deleted_invoices', 'payments', 'inventory']) scheduleTenantChangeBroadcast(res, tenantId, table);
      if (result.restoredSerials.length > 0) scheduleTenantChangeBroadcast(res, tenantId, 'work_orders');
      res.json({ success: true, data: result });
    })
  );

  return router;
}
