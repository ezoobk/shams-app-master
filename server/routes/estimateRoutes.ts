import { Router, type Request, type Response } from 'express';
import { CalculateEstimateSchema } from '../schemas/serviceSchemas';
import { calculateEstimatePricing } from '../services/estimateService';

export function createEstimateRouter(): Router {
  const router = Router();

  router.post('/calculate', (req: Request, res: Response) => {
    const parseResult = CalculateEstimateSchema.safeParse(req.body);
    if (!parseResult.success) {
      return res.status(400).json({
        success: false,
        error: 'بيانات غير صالحة',
        details: parseResult.error.format(),
      });
    }

    const { materials, profitPercentage, sellPrice } = parseResult.data;
    const result = calculateEstimatePricing({
      materials,
      profitPercentage,
      sellPrice,
    });

    return res.json({ success: true, data: result });
  });

  return router;
}
