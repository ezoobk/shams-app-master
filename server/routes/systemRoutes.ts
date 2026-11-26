import { Router, type Request, type Response } from 'express';
import { generateNextIdInTx } from '../db/repos/idGeneratorRepo';
import { withTenantTxRoute } from '../middleware/routeHelpers';

/**
 * Health, migration status, and atomic tenant-scoped serial ID generation routes.
 */
export function createSystemRouter(): Router {
  const router = Router();

  router.get('/health', (_req: Request, res: Response) => {
    res.json({
      success: true,
      status: 'ok',
      uptime: process.uptime(),
      timestamp: new Date().toISOString(),
      capabilities: {
        nativePdf: false,
        directZkSync: false,
      },
    });
  });

  router.get('/migration-status', (_req: Request, res: Response) => {
    res.json({ success: true, data: false });
  });

  router.post(
    '/generate-id',
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      const body = (req.body ?? {}) as Record<string, unknown>;
      const type = typeof body.type === 'string' ? body.type.trim() : '';
      if (!type) {
        res.status(400).json({ success: false, error: 'نوع المعرّف (type) مطلوب' });
        return;
      }

      const yearOverride =
        typeof body.yearOverride === 'number' && Number.isFinite(body.yearOverride)
          ? Math.trunc(body.yearOverride)
          : undefined;

      const result = await generateNextIdInTx({
        type,
        customerName: typeof body.customerName === 'string' ? body.customerName : '',
        extraText: typeof body.extraText === 'string' ? body.extraText : '',
        yearOverride,
      });

      res.json({
        ...result,
        data: { ...result },
      });
    })
  );

  return router;
}
