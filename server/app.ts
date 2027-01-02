import fs from 'node:fs';
import path from 'node:path';
import express, { type Express, type Request, type Response } from 'express';
import type { DestinationStream } from 'pino';
import { loadLocalEnvIfPresent } from './db/migrate';
import { authMiddleware } from './middleware/auth';
import { buildAppLogger, createRequestLoggerMiddleware, getDefaultAppLogger } from './middleware/requestLogger';
import { requireFeature, requireWritableSubscription } from './middleware/quotaGuard';
import { apiErrorHandler } from './middleware/routeHelpers';
import {
  buildAuthRateLimiter,
  buildCompressionMiddleware,
  buildCorsMiddleware,
  buildGlobalRateLimiter,
  buildHelmetMiddleware,
} from './middleware/security';
import { requireTablePermission, withSalariesHiddenRoute } from './middleware/tablePermission';
import { createWebAppRouter } from './middleware/webApp';
import { createAttendanceRouter } from './routes/attendanceRoutes';
import { createAuthRouter } from './routes/authRoutes';
import { createTwoFactorRouter } from './routes/twoFactorRoutes';
import { createPasswordResetRouter } from './routes/passwordResetRoutes';
import { createCollectionRouter } from './routes/collectionRoutes';
import { createDesktopBridgeRouter } from './routes/desktopBridgeRoutes';
import { createEstimateRouter } from './routes/estimateRoutes';
import { createEventsRouter } from './routes/eventsRoutes';
import { createInvoiceRouter } from './routes/invoiceRoutes';
import { createOnboardingRouter } from './routes/onboardingRoutes';
import { createPublicProfileRouter } from './routes/publicProfileRoutes';
import { createPublicPurchaseRequestRouter, createTenantPurchaseRequestRouter } from './routes/purchaseRequestRoutes';
import { createPayrollRouter } from './routes/payrollRoutes';
import { createPgHrDataReader } from './routes/pgRouteDeps';
import { withTenantTxRoute } from './middleware/routeHelpers';
import { createStorageRouter } from './routes/storageRoutes';
import { createJobsRouter } from './routes/jobsRoutes';
import { createNotificationRouter } from './routes/notificationRoutes';
import { createSubscriptionRouter } from './routes/subscriptionRoutes';
import { createAdminBillingRouter } from './routes/adminBillingRoutes';
import { createSuperAdminRouter } from './routes/superAdminRoutes';
import { createAgentRouter } from './routes/agentRoutes';
import { createSystemRouter } from './routes/systemRoutes';
import { createPaymentRouter } from './routes/paymentRoutes';
import { createPosRouter } from './routes/posRoutes';
import { createWorkOrderRouter } from './routes/workOrderRoutes';
import { createInventoryRouter } from './routes/inventoryRoutes';
import { createPurchaseRouter } from './routes/purchaseRoutes';
import { createOpenWorkOrderRouter } from './routes/openWorkOrderRoutes';

export interface CreateServerAppOptions {
  serveStatic?: boolean;
  distDir?: string;
  logDestination?: DestinationStream;
  logLevel?: string;
}

/**
 * Builds the standalone TypeScript Express application backed by PostgreSQL 17 + RLS.
 */
export function createServerApp(options: CreateServerAppOptions = {}): Express {
  loadLocalEnvIfPresent(process.cwd());

  const app = express();
  const appLogger =
    options.logDestination || options.logLevel
      ? buildAppLogger({ destination: options.logDestination, level: options.logLevel })
      : getDefaultAppLogger();
  app.use(createRequestLoggerMiddleware(appLogger));
  const trustProxyRaw = process.env.TRUST_PROXY?.trim();
  if (trustProxyRaw) {
    const parsedHops = Number(trustProxyRaw);
    app.set(
      'trust proxy',
      Number.isInteger(parsedHops) && parsedHops >= 0
        ? parsedHops
        : trustProxyRaw.toLowerCase() === 'true'
          ? 1
          : trustProxyRaw
    );
  }
  const serveStatic = options.serveStatic ?? process.env.SERVE_STATIC !== 'false';
  const distPath = options.distDir ?? path.resolve(process.cwd(), 'dist');

  app.use(buildHelmetMiddleware());
  app.use(buildCorsMiddleware());
  app.use('/api/', buildGlobalRateLimiter());
  app.use('/api/auth/', buildAuthRateLimiter());
  app.use(buildCompressionMiddleware());
  app.use(express.json({ limit: '50mb' }));

  app.use('/api', authMiddleware);
  app.use('/api', requireWritableSubscription);

  // Public, Health, Auth, Onboarding, Subscription Catalog/Status, and Atomic ID generation
  app.use('/api', createSystemRouter());
  app.use('/api', createAuthRouter());
  app.use('/api', createTwoFactorRouter());
  app.use('/api', createPasswordResetRouter());
  app.use('/api', createOnboardingRouter());
  app.use('/api', createPublicProfileRouter());
  app.use('/api', createPublicPurchaseRequestRouter());
  app.use('/api', createSubscriptionRouter());
  app.use('/api', createAdminBillingRouter());
  app.use('/api', createSuperAdminRouter());

  // Isolated tenant SSE hub (deliberately holds zero DB connections)
  app.use('/api/events', createEventsRouter());

  // Phase 4.1: Asynchronous Tenant-Isolated Report Export Jobs (BullMQ / Dev InProcess)
  app.use('/api', createJobsRouter());

  // Phase 4.2: Tenant-Isolated WhatsApp & SMS Notifications
  app.use('/api', createNotificationRouter());

  // Tenant-scoped object storage upload, presigning, and HMAC signed delivery
  app.use('/api', createStorageRouter());

  // Desktop/Electron compatibility bridges, cloud ZKTeco agent ingestion & tenant JSON backup export
  app.use('/api', createAgentRouter());
  app.use('/api', createDesktopBridgeRouter());

  // Modular calculation & HR services wired to PostgreSQL + RLS adapter
  const pgHrReader = createPgHrDataReader();
  app.use(
    '/api/attendance',
    requireFeature('attendance'),
    requireTablePermission('hr_attendance_logs', 'read'),
    createAttendanceRouter({ reader: pgHrReader, wrapRoute: withSalariesHiddenRoute })
  );
  app.use(
    '/api/payroll',
    requireFeature('hr'),
    requireTablePermission('hr_payroll_records', 'read'),
    createPayrollRouter({ reader: pgHrReader, wrapRoute: withTenantTxRoute })
  );
  app.use('/api/invoices', requireFeature('invoices'), createInvoiceRouter());
  app.use('/api/purchase-requests', requireFeature('public_requests'), createTenantPurchaseRequestRouter());
  // Quick sale: invoice + receipt vouchers + sold serials in one transaction (docs/design/quick-sale-pos.md)
  app.use('/api/pos', requireFeature('pos'), createPosRouter());
  // The cost calculator is shared by the estimates and work-order screens.
  app.use('/api/estimates', requireFeature(['estimates', 'work_orders']), createEstimateRouter());
  app.use('/api/inventory', requireFeature('inventory'), createInventoryRouter());
  app.use('/api/purchases', requireFeature('purchases'), createPurchaseRouter());
  app.use('/api/work-orders', requireFeature('work_orders'), createWorkOrderRouter());
  app.use('/api/open-work-orders', requireFeature('work_orders'), createOpenWorkOrderRouter());

  // Payments ledger, account statements and balances (Phase 4)
  app.use('/api', createPaymentRouter());

  // RLS-protected generic collections, store, and document lookups
  app.use('/api', createCollectionRouter());

  // Prevent unmatched `/api/*` requests from falling through to SPA HTML
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ success: false, error: 'نقطة النهاية غير موجودة (404 API Route Not Found)' });
  });

  if (serveStatic && fs.existsSync(distPath)) {
    app.use(createWebAppRouter(distPath));
  }

  app.use(apiErrorHandler);
  return app;
}
