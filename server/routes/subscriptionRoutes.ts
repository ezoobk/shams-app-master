import { Router, type Request, type Response } from 'express';
import { withTenantTxRoute, wrapAsyncHandler } from '../middleware/routeHelpers';
import {
  fetchTenantSubscriptionStatusInTx,
  getPublicPlans,
} from '../services/subscriptionService';

/**
 * Public plan catalog and tenant-scoped subscription entitlement status endpoints.
 */
export function createSubscriptionRouter(): Router {
  const router = Router();

  router.get(
    '/plans',
    wrapAsyncHandler(async (_req: Request, res: Response) => {
      const plans = await getPublicPlans();
      res.json({ success: true, data: plans });
    })
  );

  router.get(
    '/subscription/status',
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      const tenantId = req.tenantContext?.tenantId ?? req.user?.tenantId ?? null;
      if (!tenantId) {
        res.json({ success: true, data: null });
        return;
      }
      const status = await fetchTenantSubscriptionStatusInTx(tenantId);
      if (!status) {
        res.status(404).json({ success: false, error: 'تعذر العثور على سجل الاشتراك للشركة.' });
        return;
      }
      res.json({ success: true, data: status });
    })
  );

  return router;
}
