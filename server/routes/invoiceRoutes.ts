import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { CalculateInvoiceSchema } from '../schemas/serviceSchemas';
import { calculateInvoiceTotals, numberToArabicWords } from '../services/invoiceService';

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

  return router;
}
