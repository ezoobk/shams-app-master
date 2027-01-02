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
import {
  assertTablePermissionInTx,
  filterPermittedUpsertInTx,
  hasStorePermissionInTx,
  PermissionDeniedError,
  tableRowReaderInTx,
} from '../middleware/tablePermission';
import { withTenantTxRoute } from '../middleware/routeHelpers';
import { txQuery } from '../db/tenantContext';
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
import { assertCashCustomerUnchangedInTx, assertNotDeletingCashCustomerInTx } from '../services/cashCustomer';
import { linkDocumentPartiesInTx, linkDocumentsToPartiesInTx, preparePartyDeletionInTx } from '../services/partyDocumentLink';
import { assertUniquePartyNamesInTx } from '../services/partyNameGuard';
import { applyStoredCreditForDocumentsInTx, releaseDocumentAllocationsInTx } from '../services/paymentService';
import {
  prepareMaterialDetailsInTx,
  preparePurchaseLinesInTx,
  releaseMaterialCategoriesInTx,
} from '../services/materialDetailsService';
import { assertBatchLimitsInTx } from '../services/batchLimits';
import { readStockBeforeInTx, syncStockAfterInTx } from '../services/inventoryDocuments';
import {
  assertMaterialsHaveNoStockInTx,
  assertStockedMaterialsKeepUnitInTx,
  trackNewMaterialsInTx,
} from '../services/inventoryService';
import { stockUserName } from './inventoryRoutes';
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
      const readRow = await tableRowReaderInTx(req, 'audit_logs');
      const entry = await getById('audit_logs', itemId);
      if (!entry) {
        res.status(404).json({ success: false, error: 'Audit log not found' });
        return;
      }
      res.json({ success: true, data: readRow(entry) });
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

      const readRow = await tableRowReaderInTx(req, table);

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
            : paged.items.map(readRow);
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
          : rows.map(readRow);
      res.json({ success: true, data: safeRows });
    })
  );

  router.get(
    '/estimates/:id/attachments',
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      const estId = typeof req.params.id === 'string' ? req.params.id : '';
      await assertTablePermissionInTx(req, 'estimates', 'read');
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
      const readRow = await tableRowReaderInTx(req, 'work_orders');
      const order = await getById('work_orders', woId);
      if (!order) {
        res.status(404).json({ success: false, error: 'Work order not found' });
        return;
      }
      res.json({ success: true, data: readRow(order) });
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
      const requiredFeature = resolveTableFeatureRequirement(table);
      if (requiredFeature) {
        await assertTenantFeatureInTx(req, requiredFeature);
      }

      const items = req.body;
      if (!Array.isArray(items) || items.length === 0) {
        res.json({ success: true });
        return;
      }

      const typedItems = await filterPermittedUpsertInTx(req, table, items as Array<Record<string, unknown>>);
      if (typedItems.length === 0) {
        res.json({ success: true });
        return;
      }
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

      if (table === 'customers') await assertCashCustomerUnchangedInTx(typedItems);
      if (table === 'customers' || table === 'suppliers') {
        await assertUniquePartyNamesInTx(table, typedItems);
      }
      const documentsLinked = table === 'customers' || table === 'suppliers' ? await linkDocumentsToPartiesInTx(table, typedItems) : 0;
      const partyLinks =
        table === 'invoices' || table === 'purchase_invoices' ? await linkDocumentPartiesInTx(table, typedItems) : [];

      const tenantId = req.tenantContext?.tenantId ?? req.user?.tenantId;
      const employeesBefore =
        table === 'hr_employees' && tenantId ? await countActiveEmployeesInTx(tenantId) : null;
      if (table === 'master_materials') {
        // New composites need the composite materials module; ones made earlier keep working and stay editable.
        const kitIds = typedItems
          .filter((item) => ['kit', 'semi'].includes(String((item as { kind?: unknown }).kind)))
          .map((item) => String((item as { id?: unknown }).id ?? ''));
        if (kitIds.length > 0) {
          const existing = await txQuery<{ id: string }>(
            `SELECT id FROM public.master_materials WHERE id = ANY($1::text[]) AND kind <> 'simple'`,
            [kitIds]
          );
          if (existing.rows.length < new Set(kitIds).size) {
            await assertTenantFeatureInTx(req, 'composite_materials');
          }
        }
      }
      if (table === 'master_materials') {
        await prepareMaterialDetailsInTx(typedItems);
        await assertStockedMaterialsKeepUnitInTx(typedItems);
      }
      if (table === 'purchase_invoices') await preparePurchaseLinesInTx(typedItems);
      const savedIds = typedItems.map((item) => item.id);
      const stockBefore = await readStockBeforeInTx(table, savedIds);
      const upsertSummary = await upsertCollection(table, typedItems);
      await assertBatchLimitsInTx(table, savedIds);
      if (await syncStockAfterInTx(table, savedIds, stockBefore, stockUserName(req))) {
        scheduleTenantChangeBroadcast(res, tenantId, 'inventory');
      }
      if (employeesBefore !== null && tenantId) {
        await enforceEmployeeQuotaAfterUpsertInTx(tenantId, employeesBefore);
      }
      if (table === 'master_materials') {
        // Validates kits (cycles, missing parts, depth) and re-rolls every kit's price from its parts.
        await recomputeCompositeMaterialsInTx();
        if (await trackNewMaterialsInTx(upsertSummary.insertedItems)) scheduleTenantChangeBroadcast(res, tenantId, 'inventory');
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
      if (documentsLinked > 0) scheduleTenantChangeBroadcast(res, tenantId, table === 'customers' ? 'invoices' : 'purchase_invoices');
      if (partyLinks.some((l) => l.created)) {
        scheduleTenantChangeBroadcast(res, tenantId, table === 'invoices' ? 'customers' : 'suppliers');
      }
      res.json(partyLinks.length > 0 ? { success: true, data: { partyLinks } } : { success: true });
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
      const requiredFeature = resolveTableFeatureRequirement(table);
      if (requiredFeature) {
        await assertTenantFeatureInTx(req, requiredFeature);
      }

      await assertTablePermissionInTx(req, table, 'delete');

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
        await assertMaterialsHaveNoStockInTx(ids as unknown[]);
      }

      if (table === 'customers') await assertNotDeletingCashCustomerInTx(ids as Array<string | number>);
      if (table === 'customers' || table === 'suppliers') await preparePartyDeletionInTx(table, ids as Array<string | number>);

      const stockBefore = await readStockBeforeInTx(table, ids as unknown[]);
      await deleteFromCollection(table, ids as Array<string | number>);
      const deleteTenantId = req.tenantContext?.tenantId ?? req.user?.tenantId;
      if (await syncStockAfterInTx(table, ids as unknown[], stockBefore, stockUserName(req))) {
        scheduleTenantChangeBroadcast(res, deleteTenantId, 'inventory');
      }
      if (table === 'material_categories' && (await releaseMaterialCategoriesInTx(ids.map(String))) > 0) {
        scheduleTenantChangeBroadcast(res, deleteTenantId, 'master_materials');
      }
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
      if (!(await hasStorePermissionInTx(req, key, 'read'))) throw new PermissionDeniedError();
      const val = await getStoreObject(key);
      res.json({ success: true, data: val });
    })
  );

  router.post(
    '/store/:key',
    ...withTenantTxRoute(async (req: Request, res: Response) => {
      const key = typeof req.params.key === 'string' ? req.params.key : '';
      let value: unknown = req.body;
      if (!(await hasStorePermissionInTx(req, key, 'write'))) {
        // The print preview saves the page scale for whoever prints; nothing else of the settings is taken.
        const printScale = Number((req.body as { printScale?: unknown } | null)?.printScale);
        if (key !== 'shams_appSettings' || !(printScale >= 50 && printScale <= 150)) throw new PermissionDeniedError();
        value = { ...(await getStoreObject<Record<string, unknown>>(key)), printScale };
      }
      await setStoreObject(key, value);
      res.json({ success: true });
    })
  );

  return router;
}
