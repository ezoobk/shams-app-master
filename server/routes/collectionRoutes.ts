import { Router, type Request, type Response } from 'express';
import type { CollectionFilterOptions } from '../db/repos/collectionMappings';
import {
  deleteFromCollection,
  getById,
  getCollection,
  getCollectionPaginated,
  getEstimateAttachments,
  getStoreObject,
  setStoreObject,
  upsertCollection,
} from '../db/repos/collectionRepo';
import { TABLE_DEFINITIONS } from '../db/repos/tableDefinitions';
import { hasPagePermission } from '../middleware/pagePermission';
import { withTenantTxRoute } from '../middleware/routeHelpers';
import {
  assertTenantFeatureInTx,
  enforceUsersDeleteInTx,
  enforceUsersUpsertInTx,
  resolveTableFeatureRequirement,
} from '../middleware/quotaGuard';
import {
  collectCollectionInsertNotificationsInTx,
  scheduleCollectionNotificationsAfterCommit,
} from '../services/notifications/notificationTriggers';
import { stripUserSecrets } from './authRoutes';
import { scheduleTenantChangeBroadcast } from './eventsRoutes';
import { refreshSessionRevocationsAfterResponse } from '../services/sessionRevocation';
import { countActiveEmployeesInTx, enforceEmployeeQuotaAfterUpsertInTx } from '../services/resourceQuotaService';
import { assertUniquePartyNamesInTx } from '../services/partyNameGuard';
import { applyStoredCreditForDocumentsInTx, releaseDocumentAllocationsInTx } from '../services/paymentService';
import {
  assertMaterialsNotUsedByCompositesInTx,
  recomputeCompositeMaterialsInTx,
} from '../services/compositeMaterialService';

function isAdminRole(role: string | undefined): boolean {
  return role === 'admin' || role === 'super_admin';
}

function validateTableParam(rawTable: string | string[] | undefined): string | null {
  const table = typeof rawTable === 'string' ? rawTable.trim() : '';
  return table && TABLE_DEFINITIONS[table] ? table : null;
}

function parseQueryString(val: unknown): string | undefined {
  if (typeof val !== 'string') return undefined;
  const trimmed = val.trim();
  return trimmed || undefined;
}

function parsePositiveInt(val: unknown): number | undefined {
  if (typeof val !== 'string' || !val.trim()) return undefined;
  const parsed = Number.parseInt(val.trim(), 10);
  return Number.isFinite(parsed) && parsed >= 1 ? parsed : undefined;
}

function extractFilterOptions(query: Request['query']): CollectionFilterOptions {
  const sortDirRaw = parseQueryString(query.sortDir)?.toLowerCase();
  const sortDir = sortDirRaw === 'asc' || sortDirRaw === 'desc' ? sortDirRaw : undefined;

  return {
    search: parseQueryString(query.search),
    startDate: parseQueryString(query.startDate),
    endDate: parseQueryString(query.endDate),
    type: parseQueryString(query.type),
    status: parseQueryString(query.status),
    sortBy: parseQueryString(query.sortBy),
    sortDir,
  };
}

/**
 * Quick sale layouts hold the limits a cashier sells under (discount limit, credit, payment methods), so
 * only someone who may arrange them can write them.
 */
function canChangeTable(req: Request, table: string): boolean {
  return table !== 'pos_layouts' || hasPagePermission(req.user, 'pos', 'configure');
}

/**
 * Collection, Store, Estimate attachment, Work Order detail, and Audit Log routes backed strictly by
 * RLS-enforced PostgreSQL repositories (`collectionRepo`).
 */
export function createCollectionRouter(): Router {
  const router = Router();

  // Specific route before `/collection/:table` so full audit snapshots return on-demand
  router.get(
    '/collection/audit_logs/:id',
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      const itemId = typeof req.params.id === 'string' ? req.params.id : '';
      const entry = await getById('audit_logs', itemId);
      if (!entry) {
        res.status(404).json({ success: false, error: 'Audit log not found' });
        return;
      }
      res.json({ success: true, data: entry });
    })
  );

  router.get(
    '/collection/:table',
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      const table = validateTableParam(req.params.table);
      if (!table) {
        res.status(400).json({ success: false, error: `Invalid or disallowed table: "${String(req.params.table)}"` });
        return;
      }
      if (table === 'users' && !isAdminRole(req.user?.role)) {
        res.status(403).json({
          success: false,
          error: 'غير مصرح: صلاحية مدير مطلوبة لعرض المستخدمين',
        });
        return;
      }
      const requiredFeature = resolveTableFeatureRequirement(table);
      if (requiredFeature) {
        await assertTenantFeatureInTx(req, requiredFeature);
      }

      const filters = extractFilterOptions(req.query);
      const pageParam = parsePositiveInt(req.query.page);
      const limitParam = parsePositiveInt(req.query.limit);

      if (pageParam !== undefined || limitParam !== undefined) {
        const paged = await getCollectionPaginated(table, {
          ...filters,
          page: pageParam ?? 1,
          limit: limitParam ?? 50,
        });
        const safeItems =
          table === 'users'
            ? paged.items
                .filter((item) => item.role !== 'super_admin')
                .map((item) => stripUserSecrets(item))
            : paged.items;
        res.json({
          success: true,
          data: safeItems,
          items: safeItems,
          total: paged.total,
          page: paged.page,
          limit: paged.limit,
          totalPages: paged.totalPages,
        });
        return;
      }

      const rows = await getCollection(table, filters);
      const safeRows =
        table === 'users'
          ? rows.filter((row) => row.role !== 'super_admin').map((row) => stripUserSecrets(row))
          : rows;
      res.json({ success: true, data: safeRows });
    })
  );

  router.get(
    '/estimates/:id/attachments',
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      const estId = typeof req.params.id === 'string' ? req.params.id : '';
      const attachments = await getEstimateAttachments(estId);
      if (attachments === null) {
        res.status(404).json({ success: false, error: 'Estimate not found' });
        return;
      }
      res.json({ success: true, data: attachments });
    })
  );

  router.get(
    '/work_orders/:id',
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      const woId = typeof req.params.id === 'string' ? req.params.id : '';
      const order = await getById('work_orders', woId);
      if (!order) {
        res.status(404).json({ success: false, error: 'Work order not found' });
        return;
      }
      res.json({ success: true, data: order });
    })
  );

  router.post(
    '/collection/:table/upsert',
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      const table = validateTableParam(req.params.table);
      if (!table) {
        res.status(400).json({ success: false, error: `Invalid or disallowed table: "${String(req.params.table)}"` });
        return;
      }
      if (table === 'users' && !isAdminRole(req.user?.role)) {
        res.status(403).json({
          success: false,
          error: 'غير مصرح: صلاحية مدير مطلوبة لتعديل المستخدمين',
        });
        return;
      }
      if (!canChangeTable(req, table)) {
        res.status(403).json({ success: false, code: 'PERMISSION_DENIED', error: 'غير مصرح: لا تملك صلاحية تنسيق لوحات البيع السريع.' });
        return;
      }
      const requiredFeature = resolveTableFeatureRequirement(table);
      if (requiredFeature) {
        await assertTenantFeatureInTx(req, requiredFeature);
      }

      const items = req.body;
      if (!Array.isArray(items) || items.length === 0) {
        res.json({ success: true });
        return;
      }

      const typedItems = items as Array<Record<string, unknown>>;
      if (table === 'users') {
        if (req.user?.role !== 'super_admin') {
          const escalatesPrivilege = typedItems.some((u) => u && u.role === 'super_admin');
          if (escalatesPrivilege) {
            res.status(403).json({
              success: false,
              error: 'غير مصرح بإنشاء أو ترقية مستخدم إلى صلاحية مدير المنصة (super_admin)',
            });
            return;
          }
        }
        const tenantId = req.tenantContext?.tenantId ?? req.user?.tenantId;
        if (tenantId) {
          await enforceUsersUpsertInTx(typedItems, tenantId);
        }
        // A user switched to inactive gets sessions_revoked_at from the DB trigger (034).
        const deactivated = typedItems.filter((u) => u && u.isActive === false && typeof u.id === 'string').map((u) => String(u.id));
        if (tenantId && deactivated.length > 0) {
          refreshSessionRevocationsAfterResponse(res, { tenantId, userIds: deactivated });
        }
      }

      if (table === 'customers' || table === 'suppliers') {
        await assertUniquePartyNamesInTx(table, typedItems);
      }

      const tenantId = req.tenantContext?.tenantId ?? req.user?.tenantId;
      const employeesBefore =
        table === 'hr_employees' && tenantId ? await countActiveEmployeesInTx(tenantId) : null;
      const upsertSummary = await upsertCollection(table, typedItems);
      if (employeesBefore !== null && tenantId) {
        await enforceEmployeeQuotaAfterUpsertInTx(tenantId, employeesBefore);
      }
      if (table === 'master_materials') {
        // Validates kits (cycles, missing parts, depth) and re-rolls every kit's price from its parts.
        await recomputeCompositeMaterialsInTx();
      }
      if (tenantId && (table === 'invoices' || table === 'purchase_invoices')) {
        // Credit kept from an earlier overpayment settles newly saved invoices (oldest first).
        await applyStoredCreditForDocumentsInTx(tenantId, table, typedItems);
      }
      if (tenantId && upsertSummary.insertedItems.length > 0) {
        const candidates = await collectCollectionInsertNotificationsInTx(
          tenantId,
          table,
          upsertSummary.insertedItems
        );
        scheduleCollectionNotificationsAfterCommit(
          res,
          tenantId,
          req.user?.id ?? 'system',
          candidates
        );
      }
      scheduleTenantChangeBroadcast(res, tenantId, table);
      res.json({ success: true });
    })
  );

  router.post(
    '/collection/:table/delete',
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      const table = validateTableParam(req.params.table);
      if (!table) {
        res.status(400).json({ success: false, error: `Invalid or disallowed table: "${String(req.params.table)}"` });
        return;
      }
      if (table === 'audit_logs') {
        res.status(403).json({
          success: false,
          error: 'غير مصرح: يُمنع حذف سجلات التدقيق (audit_logs)',
        });
        return;
      }
      if (table === 'users' && !isAdminRole(req.user?.role)) {
        res.status(403).json({
          success: false,
          error: 'غير مصرح: صلاحية مدير مطلوبة لحذف المستخدمين',
        });
        return;
      }
      if (!canChangeTable(req, table)) {
        res.status(403).json({ success: false, code: 'PERMISSION_DENIED', error: 'غير مصرح: لا تملك صلاحية تنسيق لوحات البيع السريع.' });
        return;
      }
      const requiredFeature = resolveTableFeatureRequirement(table);
      if (requiredFeature) {
        await assertTenantFeatureInTx(req, requiredFeature);
      }

      const ids = (req.body as { ids?: unknown } | undefined)?.ids;
      if (!Array.isArray(ids) || ids.length === 0) {
        res.json({ success: true });
        return;
      }

      if (table === 'users') {
        await enforceUsersDeleteInTx(ids as Array<string | number>);
        // Deleted users' open sessions end too (DB trigger, migration 034).
        const delTenant = req.tenantContext?.tenantId ?? req.user?.tenantId;
        if (delTenant) refreshSessionRevocationsAfterResponse(res, { tenantId: delTenant, userIds: ids.map(String) });
      }

      if (table === 'master_materials') {
        await assertMaterialsNotUsedByCompositesInTx(ids as Array<string | number>);
      }

      await deleteFromCollection(table, ids as Array<string | number>);
      const deleteTenantId = req.tenantContext?.tenantId ?? req.user?.tenantId;
      if (deleteTenantId && (table === 'invoices' || table === 'purchase_invoices')) {
        // Shares of spread vouchers on the deleted invoices go back to the party's credit.
        await releaseDocumentAllocationsInTx(
          deleteTenantId,
          table,
          (ids as unknown[]).filter((id) => id !== null && id !== undefined).map(String)
        );
      }
      scheduleTenantChangeBroadcast(res, deleteTenantId, table);
      res.json({ success: true });
    })
  );

  router.get(
    '/store/:key',
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      const key = typeof req.params.key === 'string' ? req.params.key : '';
      const val = await getStoreObject(key);
      res.json({ success: true, data: val });
    })
  );

  router.post(
    '/store/:key',
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      const key = typeof req.params.key === 'string' ? req.params.key : '';
      await setStoreObject(key, req.body);
      res.json({ success: true });
    })
  );

  return router;
}
