import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { canSeeStockCosts, canSeeStockQuantities } from '../../src/config/tablePermissions';
import { withTenantTxRoute } from '../middleware/routeHelpers';
import { currentUserInTx, PermissionDeniedError } from '../middleware/tablePermission';
import { hasPagePermission } from '../middleware/pagePermission';
import {
  activateInventoryInTx,
  adjustStockInTx,
  getInventoryStateInTx,
  getProductionStockInTx,
  issueProductionInTx,
  listAdjustmentsInTx,
  listMovementsInTx,
  updateInventorySettingsInTx,
  updateStockItemInTx,
} from '../services/inventoryService';
import {
  assembleInTx,
  cancelAssemblyInTx,
  createWarehouseInTx,
  listAssembliesInTx,
  listTransfersInTx,
  transferStockInTx,
  updateWarehouseInTx,
} from '../services/stockWarehouseService';
import { getInventoryReportInTx } from '../services/inventoryReports';
import { scheduleTenantChangeBroadcast } from './eventsRoutes';

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const qty = z.coerce.number().min(0, 'الكمية لا تكون سالبة').max(100_000_000);
const cost = z.coerce.number().min(0, 'التكلفة لا تكون سالبة').max(1_000_000_000).optional().nullable();
const materialId = z.coerce.string().trim().min(1).max(120);

const activateSchema = z.object({
  lines: z.array(z.object({ materialId, qty, unitCost: cost })).max(5000).default([]),
  trackNew: z.boolean().default(true),
});
const adjustSchema = z.object({
  mode: z.enum(['set', 'add']),
  reason: z.string().trim().min(1, 'اكتب سبب التسوية').max(300),
  warehouseId: z.string().trim().max(60).optional().nullable(),
  lines: z
    .array(z.object({ materialId, qty: z.coerce.number().min(-100_000_000).max(100_000_000), unitCost: cost }))
    .min(1, 'أضف مادة واحدة على الأقل')
    .max(5000),
});
const itemSchema = z.object({
  tracked: z.boolean().optional(),
  reorderLevel: z.coerce.number().min(0).max(100_000_000).nullable().optional(),
  qty: qty.optional(),
  unitCost: cost,
});
const warehouseId = z.string().trim().min(1).max(60);
const warehouseName = z.string().trim().min(1, 'اكتب اسم المخزن').max(80);
const qtyLines = z.array(z.object({ materialId, qty })).min(1, 'أضف مادة واحدة على الأقل').max(2000);
const note = z.string().trim().max(300).optional().nullable();
const issueSchema = z.object({
  warehouseId: warehouseId.optional().nullable(),
  lines: z
    .array(z.object({ key: z.string().min(1).max(120), issued: qty, later: z.boolean().default(false), materialId: materialId.optional().nullable() }))
    .min(1)
    .max(500),
});
const movementsSchema = z.object({
  materialId: z.string().max(120).optional(),
  from: day.optional(),
  to: day.optional(),
  kind: z.string().max(40).optional(),
  before: z.coerce.number().int().positive().optional(),
  limit: z.coerce.number().int().min(1).max(500).default(100),
});

export const stockUserName = (req: Request): string => req.user?.displayName || req.user?.username || String(req.user?.id ?? 'user');

type Can = (page: string, action: string) => boolean;

/** Permissions as saved now, not as they were at sign-in. */
async function viewer(req: Request) {
  const user = await currentUserInTx(req);
  const can: Can = (page, action) => hasPagePermission(user ?? undefined, page, action);
  return { user, can, costs: canSeeStockCosts(user) };
}

function need(ok: boolean): void {
  if (!ok) throw new PermissionDeniedError();
}

function parse<T>(schema: z.ZodType<T>, value: unknown, res: Response): T | null {
  const parsed = schema.safeParse(value ?? {});
  if (parsed.success) return parsed.data;
  res.status(400).json({ success: false, code: 'INVALID_INVENTORY_INPUT', error: parsed.error.issues[0]?.message || 'البيانات غير صالحة.' });
  return null;
}

/** Stock (`/api/inventory`, mounted behind the inventory module, which comes with estimates). */
export function createInventoryRouter(): Router {
  const router = Router();
  const changed = (req: Request, res: Response) => scheduleTenantChangeBroadcast(res, req.tenantContext?.tenantId, 'inventory');

  // Sales, purchases and production show what is available, so they read quantities without the stock page.
  router.get(
    '/state',
    ...withTenantTxRoute(async (req, res) => {
      const { user, costs } = await viewer(req);
      need(canSeeStockQuantities(user));
      res.json({ success: true, data: await getInventoryStateInTx(costs) });
    })
  );

  router.post(
    '/activate',
    ...withTenantTxRoute(async (req, res) => {
      need((await viewer(req)).can('inventory', 'manage'));
      const input = parse(activateSchema, req.body, res);
      if (!input) return;
      await activateInventoryInTx({ ...input, by: stockUserName(req) });
      changed(req, res);
      res.json({ success: true });
    })
  );

  router.patch(
    '/settings',
    ...withTenantTxRoute(async (req, res) => {
      need((await viewer(req)).can('inventory', 'manage'));
      const input = parse(z.object({ enabled: z.literal(false).optional(), trackNew: z.boolean().optional() }), req.body, res);
      if (!input) return;
      await updateInventorySettingsInTx(input);
      changed(req, res);
      res.json({ success: true });
    })
  );

  router.patch(
    '/items/:id',
    ...withTenantTxRoute(async (req, res) => {
      need((await viewer(req)).can('inventory', 'adjust'));
      const input = parse(itemSchema, req.body, res);
      if (!input) return;
      await updateStockItemInTx(String(req.params.id), input, stockUserName(req));
      changed(req, res);
      res.json({ success: true });
    })
  );

  router.get(
    '/movements',
    ...withTenantTxRoute(async (req, res) => {
      const { can, costs } = await viewer(req);
      need(can('inventory', 'view'));
      const query = parse(movementsSchema, req.query, res);
      if (!query) return;
      res.json({ success: true, data: await listMovementsInTx(query, costs) });
    })
  );

  router.get(
    '/adjustments',
    ...withTenantTxRoute(async (req, res) => {
      const { can, costs } = await viewer(req);
      need(can('inventory', 'view'));
      res.json({ success: true, data: await listAdjustmentsInTx(costs) });
    })
  );

  router.post(
    '/adjustments',
    ...withTenantTxRoute(async (req, res) => {
      need((await viewer(req)).can('inventory', 'adjust'));
      const input = parse(adjustSchema, req.body, res);
      if (!input) return;
      const data = await adjustStockInTx({ ...input, by: stockUserName(req) });
      changed(req, res);
      res.status(201).json({ success: true, data });
    })
  );

  router.post(
    '/warehouses',
    ...withTenantTxRoute(async (req, res) => {
      need((await viewer(req)).can('inventory', 'manage'));
      const input = parse(z.object({ name: warehouseName }), req.body, res);
      if (!input) return;
      const data = await createWarehouseInTx(input.name);
      changed(req, res);
      res.status(201).json({ success: true, data });
    })
  );

  router.patch(
    '/warehouses/:id',
    ...withTenantTxRoute(async (req, res) => {
      need((await viewer(req)).can('inventory', 'manage'));
      const input = parse(z.object({ name: warehouseName.optional(), isDefault: z.literal(true).optional(), isActive: z.boolean().optional() }), req.body, res);
      if (!input) return;
      await updateWarehouseInTx(String(req.params.id), input);
      changed(req, res);
      res.json({ success: true });
    })
  );

  router.get(
    '/transfers',
    ...withTenantTxRoute(async (req, res) => {
      need((await viewer(req)).can('inventory', 'view'));
      res.json({ success: true, data: await listTransfersInTx() });
    })
  );

  router.post(
    '/transfers',
    ...withTenantTxRoute(async (req, res) => {
      need((await viewer(req)).can('inventory', 'adjust'));
      const input = parse(z.object({ from: warehouseId, to: warehouseId, lines: qtyLines, note }), req.body, res);
      if (!input) return;
      const data = await transferStockInTx({ ...input, by: stockUserName(req) });
      changed(req, res);
      res.status(201).json({ success: true, data });
    })
  );

  router.get(
    '/assemblies',
    ...withTenantTxRoute(async (req, res) => {
      const { can, costs } = await viewer(req);
      need(can('inventory', 'view'));
      res.json({ success: true, data: await listAssembliesInTx(costs) });
    })
  );

  router.post(
    '/assemblies',
    ...withTenantTxRoute(async (req, res) => {
      need((await viewer(req)).can('inventory', 'adjust'));
      const input = parse(z.object({ materialId, qty, parts: qtyLines, warehouseId: warehouseId.optional().nullable(), note }), req.body, res);
      if (!input) return;
      const data = await assembleInTx({ ...input, by: stockUserName(req) });
      changed(req, res);
      res.status(201).json({ success: true, data });
    })
  );

  router.post(
    '/assemblies/:id/cancel',
    ...withTenantTxRoute(async (req, res) => {
      need((await viewer(req)).can('inventory', 'adjust'));
      await cancelAssemblyInTx(String(req.params.id), stockUserName(req));
      changed(req, res);
      res.json({ success: true });
    })
  );

  router.get(
    '/report',
    ...withTenantTxRoute(async (req, res) => {
      const { can } = await viewer(req);
      // The company's profit: estimators see material costs, but not this.
      need(can('inventory', 'view') && can('inventory', 'view_costs'));
      const query = parse(z.object({ from: day, to: day }), req.query, res);
      if (!query) return;
      res.json({ success: true, data: await getInventoryReportInTx(query.from, query.to) });
    })
  );

  // Whoever changes a product to «ready» sees what that takes, without the permission to issue by hand.
  router.get(
    '/production/:serial',
    ...withTenantTxRoute(async (req, res) => {
      const { can, costs } = await viewer(req);
      need(can('workOrders', 'view'));
      res.json({ success: true, data: await getProductionStockInTx(String(req.params.serial), costs, /^\d+$/.test(String(req.query.ready)) ? Number(req.query.ready) : undefined) });
    })
  );

  router.post(
    '/production/:serial/issue',
    ...withTenantTxRoute(async (req, res) => {
      need((await viewer(req)).can('workOrders', 'issue_materials'));
      const input = parse(issueSchema, req.body, res);
      if (!input) return;
      await issueProductionInTx(String(req.params.serial), input.lines, stockUserName(req), input.warehouseId);
      changed(req, res);
      res.json({ success: true });
    })
  );

  return router;
}
