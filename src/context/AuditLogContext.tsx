import { isBatchLine, withReadyQty } from '../config/productionBatch';
import React, { createContext, useContext, useEffect, useCallback, useRef, useMemo } from 'react';
import { useDatabaseCollection } from '../hooks/useDatabaseCollection';
import { useAuth } from './AuthContext';
import { useSubscription } from './SubscriptionContext';
import { getCollection, bulkUpsert, bulkDelete, getAuditLog } from '../api/client';
import { formatCurrency } from '../utils/formatters';
import type {
  AuditActionType,
  AuditLogEntry,
  LogActivityParams,
  AuditStateSnapshot,
  Invoice,
  InvoiceItem,
  WorkOrder,
  WorkOrderItem,
  ShippingOrder,
  ShippingOrderItem,
  Estimate,
} from '../types';

export type { AuditActionType, AuditLogEntry, LogActivityParams };

interface AuditLogContextType {
  logs: AuditLogEntry[];
  isLoading: boolean;
  logActivity: (entry: LogActivityParams) => Promise<void>;
  revertAction: (logId: string) => Promise<{ success: boolean; message: string }>;
  clearLogs: (olderThanDays?: number) => Promise<void>;
}

const AuditLogContext = createContext<AuditLogContextType | undefined>(undefined);

/** Helper to dispatch an audit log event from anywhere without requiring hooks */
export const logAudit = (entry: LogActivityParams) => {
  window.dispatchEvent(new CustomEvent('shams-audit-log', { detail: entry }));
};

type RawAuditLog = Partial<AuditLogEntry> & {
  id?: string | number;
  data?: string | (Partial<AuditLogEntry> & Record<string, unknown>);
};

const normalizeLogEntry = (entry: RawAuditLog): AuditLogEntry => {
  if (!entry) return entry as AuditLogEntry;
  let parsed: Partial<AuditLogEntry> & Record<string, unknown> = { ...entry };
  if (entry.data) {
    if (typeof entry.data === 'string') {
      try {
        parsed = { ...entry, ...(JSON.parse(entry.data) as Record<string, unknown>) };
      } catch {
        parsed = { ...entry };
      }
    } else if (typeof entry.data === 'object') {
      parsed = { ...entry, ...entry.data };
    }
  }
  const result: AuditLogEntry & { data?: unknown } = {
    ...parsed,
    id: String(parsed.id || entry.id || ''),
    timestamp: String(parsed.timestamp || entry.timestamp || new Date().toISOString()),
    userId: String(parsed.userId || 'admin-root'),
    userName: String(parsed.userName || 'admin'),
    userDisplayName: String(parsed.userDisplayName || 'المدير'),
    userRole: parsed.userRole ? String(parsed.userRole) : 'admin',
    actionType: (parsed.actionType as AuditActionType) || 'create',
    entityType: String(parsed.entityType || 'عام'),
    entityId: parsed.entityId ? String(parsed.entityId) : undefined,
    title: String(parsed.title || '--'),
    details: String(parsed.details || ''),
    targetCollection: parsed.targetCollection ? String(parsed.targetCollection) : undefined,
    previousState: parsed.previousState as AuditStateSnapshot | null | undefined,
    nextState: parsed.nextState as AuditStateSnapshot | null | undefined,
    hasPreviousState: Boolean(parsed.hasPreviousState),
    isReverted: Boolean(parsed.isReverted),
    revertedAt: parsed.revertedAt ? String(parsed.revertedAt) : undefined,
    revertedBy: parsed.revertedBy ? String(parsed.revertedBy) : undefined
  };
  delete result.data;
  return result;
};

export const AuditLogProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser } = useAuth();
  const { isLoading: subLoading, hasFeature } = useSubscription();
  const shippingAllowed = !subLoading && hasFeature('shipping');
  const [rawLogs, setRawLogs, isLoading] = useDatabaseCollection<RawAuditLog>('audit_logs', []);
  const isBootstrapped = useRef(false);

  const logs = useMemo(() => {
    return rawLogs.map(normalizeLogEntry);
  }, [rawLogs]);

  const setLogs = useCallback((updater: AuditLogEntry[] | ((prev: AuditLogEntry[]) => AuditLogEntry[])) => {
    return setRawLogs(prev => {
      const normalizedPrev = prev.map(normalizeLogEntry);
      const next = typeof updater === 'function' ? updater(normalizedPrev) : updater;
      return next.map(normalizeLogEntry);
    });
  }, [setRawLogs]);

  // Initial seed from existing documents if collection is completely empty
  useEffect(() => {
    if (!isLoading && logs.length === 0 && !isBootstrapped.current) {
      isBootstrapped.current = true;
      const initialLogs: AuditLogEntry[] = [];

      try {
        // 1. Invoices
        const rawInvs = localStorage.getItem('shams_invoices');
        if (rawInvs) {
          const invs = JSON.parse(rawInvs);
          if (Array.isArray(invs)) {
            invs.slice(0, 50).forEach((inv: Invoice) => {
              initialLogs.push({
                id: `init-inv-${inv.id}`,
                timestamp: inv.date || new Date().toISOString(),
                userId: 'admin-root',
                userName: 'admin',
                userDisplayName: 'المدير',
                userRole: 'admin',
                actionType: 'create',
                entityType: 'فواتير المبيعات',
                entityId: inv.id,
                title: `إنشاء فاتورة ${inv.type === 'final' ? 'نهائية' : 'مبدئية'}: ${inv.id}`,
                details: `العميل: ${inv.customerName || '--'} | الإجمالي: ${inv.totalAmount ? formatCurrency(inv.totalAmount) : '--'} د.ل`,
                targetCollection: 'invoices',
                nextState: inv
              });
            });
          }
        }

        // 2. Work Orders
        const rawWOs = localStorage.getItem('shams_workOrders');
        if (rawWOs) {
          const wos = JSON.parse(rawWOs);
          if (Array.isArray(wos)) {
            wos.slice(0, 50).forEach((wo: WorkOrder) => {
              const descs = (wo.items || []).map((i: WorkOrderItem) => i.desc).filter(Boolean).join('، ');
              initialLogs.push({
                id: `init-wo-${wo.id}`,
                timestamp: wo.date || new Date().toISOString(),
                userId: 'admin-root',
                userName: 'admin',
                userDisplayName: 'المدير',
                userRole: 'admin',
                actionType: 'create',
                entityType: 'أوامر التصنيع',
                entityId: wo.id,
                title: `إنشاء أمر تصنيع: ${wo.id}`,
                details: `المنتجات: ${descs || '--'} (${wo.items?.length || 0} بنود)`,
                targetCollection: 'work_orders',
                nextState: wo
              });
            });
          }
        }

        // 3. Shipping Orders
        const rawSOs = localStorage.getItem('shams_shippingOrders');
        if (rawSOs) {
          const sos = JSON.parse(rawSOs);
          if (Array.isArray(sos)) {
            sos.slice(0, 50).forEach((so: ShippingOrder) => {
              initialLogs.push({
                id: `init-so-${so.id}`,
                timestamp: so.date || new Date().toISOString(),
                userId: 'admin-root',
                userName: 'admin',
                userDisplayName: 'المدير',
                userRole: 'admin',
                actionType: 'create',
                entityType: 'أوامر النقل',
                entityId: so.id,
                title: `إنشاء أمر نقل: ${so.id}`,
                details: `السائق: ${so.driverName || '--'} | الوجهة: ${so.destination || '--'}`,
                targetCollection: 'shipping_orders',
                nextState: so
              });
            });
          }
        }

        // 4. Estimates
        const rawEsts = localStorage.getItem('shams_estimates');
        if (rawEsts) {
          const ests = JSON.parse(rawEsts);
          if (Array.isArray(ests)) {
            ests.slice(0, 50).forEach((est: Estimate) => {
              initialLogs.push({
                id: `init-est-${est.id}`,
                timestamp: est.date || new Date().toISOString(),
                userId: 'admin-root',
                userName: 'admin',
                userDisplayName: 'المدير',
                userRole: 'admin',
                actionType: 'create',
                entityType: 'التقديرات',
                entityId: String(est.id),
                title: `إنشاء تقدير: ${est.desc || est.id}`,
                details: `سعر البيع المقترح: ${est.sellPrice ? formatCurrency(est.sellPrice) : '--'} د.ل`,
                targetCollection: 'estimates',
                nextState: est
              });
            });
          }
        }
      } catch (err) {
        console.warn('Initial audit log seeding skipped:', err);
      }

      if (initialLogs.length > 0) {
        initialLogs.sort((a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime());
        setLogs(initialLogs);
      }
    }
  }, [isLoading, logs.length, setLogs]);

  const logActivity = useCallback(async (entry: LogActivityParams) => {
    const newLog: AuditLogEntry = {
      id: `audit-${Date.now()}-${Math.random().toString(36).substring(2, 7)}`,
      timestamp: new Date().toISOString(),
      userId: entry.userId || currentUser?.id || 'admin-root',
      userName: entry.userName || currentUser?.username || 'admin',
      userDisplayName: entry.userDisplayName || currentUser?.displayName || 'المدير',
      userRole: currentUser?.role || 'admin',
      actionType: entry.actionType,
      entityType: entry.entityType,
      entityId: entry.entityId,
      title: entry.title,
      details: entry.details,
      targetCollection: entry.targetCollection,
      previousState: entry.previousState,
      nextState: entry.nextState,
      isReverted: false
    };

    setLogs(prev => {
      const updated = [newLog, ...prev];
      if (updated.length > 5000) {
        return updated.slice(0, 5000);
      }
      return updated;
    });
  }, [currentUser, setLogs]);

  // Listen to shams-audit-log window events
  useEffect(() => {
    const handleEvent = (e: Event) => {
      const customEvent = e as CustomEvent<LogActivityParams>;
      if (customEvent.detail) {
        logActivity(customEvent.detail);
      }
    };

    window.addEventListener('shams-audit-log', handleEvent);
    return () => window.removeEventListener('shams-audit-log', handleEvent);
  }, [logActivity]);

  // Rollback / Undo implementation
  const revertAction = async (logId: string): Promise<{ success: boolean; message: string }> => {
    const foundLog = logs.find((l: AuditLogEntry) => l.id === logId);
    if (!foundLog) {
      return { success: false, message: 'سجل الحركة غير موجود.' };
    }
    let log: AuditLogEntry = foundLog;
    if (log.isReverted) {
      return { success: false, message: 'تم التراجع عن هذه الحركة مسبقاً.' };
    }
    if (!log.previousState && log.hasPreviousState) {
      try {
        const fullRes = await getAuditLog(logId);
        if (fullRes.success && fullRes.data) {
          log = { ...log, ...fullRes.data };
        }
      } catch (e) {
        console.error('Failed to load full audit log for revert:', e);
      }
    }
    if (!log.targetCollection) {
      return { success: false, message: 'هذه الحركة لا تدعم التراجع التلقائي لأنها لا تتضمن لقطة حالة سابقة.' };
    }

    try {
      const table = log.targetCollection;

      // ── 1. Work Orders Reversal ────────────────────────────────────────────
      if (table === 'work_orders') {
        if (log.actionType === 'create') {
          // Check if any items in this work order have been sold or shipped
          const woRes = await getCollection<WorkOrder>('work_orders');
          const allWos = woRes.data || [];
          // One issue may have made many orders: they are undone together.
          const issued = (log.nextState as { orderIds?: unknown } | null | undefined)?.orderIds;
          const ids = Array.isArray(issued) ? issued.map(String) : [String(log.entityId)];
          const targets = allWos.filter(w => ids.includes(String(w.id)));
          if (targets.length === 0) {
            return { success: false, message: 'أمر التصنيع غير موجود في النظام (ربما تم إلغاؤه بالفعل).' };
          }

          const invRes = await getCollection<Invoice>('invoices');
          const allInvs = invRes.data || [];
          const shpRes = shippingAllowed
            ? await getCollection<ShippingOrder>('shipping_orders')
            : { success: true, data: [] as ShippingOrder[] };
          const allShps = shpRes.data || [];

          const sns = targets.flatMap(w => w.items || []).map((i: WorkOrderItem) => i.serialNumber).filter((sn): sn is string => Boolean(sn));
          const linkedInv = allInvs.find(inv => (inv.items || []).some((i: InvoiceItem) => i.serialNumber ? sns.includes(i.serialNumber) : false));
          if (linkedInv) {
            return {
              success: false,
              message: `لا يمكن التراجع عن أمر التصنيع لأن أحد منتجاته تم بيعه في الفاتورة رقم (${linkedInv.id}). يرجى إلغاء الفاتورة أولاً.`
            };
          }

          const linkedShp = allShps.find(shp => (shp.items || []).some((i: ShippingOrderItem) => i.serialNumber ? sns.includes(i.serialNumber) : false));
          if (linkedShp) {
            return {
              success: false,
              message: `لا يمكن التراجع عن أمر التصنيع لأن أحد منتجاته تم نقله في أمر النقل رقم (${linkedShp.id}). يرجى إلغاء أمر النقل أولاً.`
            };
          }

          // Safe to delete work order
          const delRes = await bulkDelete('work_orders', targets.map(w => w.id));
          if (!delRes.success) throw new Error(delRes.error);
          window.dispatchEvent(new CustomEvent('shams-db-change', { detail: 'work_orders' }));
        } 
        else if (log.actionType === 'edit') {
          if (!log.previousState) {
            return { success: false, message: 'لا توجد بيانات سابقة محفوظة للتراجع عن هذا التعديل.' };
          }
          const upRes = await bulkUpsert('work_orders', [log.previousState]);
          if (!upRes.success) throw new Error(upRes.error);
          window.dispatchEvent(new CustomEvent('shams-db-change', { detail: 'work_orders' }));
        } 
        else if (log.actionType === 'delete') {
          if (!log.previousState) {
            return { success: false, message: 'لا توجد بيانات محفوظة لاستعادة أمر التصنيع المحذوف.' };
          }
          const upRes = await bulkUpsert('work_orders', [log.previousState]);
          if (!upRes.success) throw new Error(upRes.error);
          window.dispatchEvent(new CustomEvent('shams-db-change', { detail: 'work_orders' }));
        } 
        else if (log.actionType === 'status_change') {
          const prevStatus = log.previousState as { woId?: string | number; serialNumber?: string; mfgStatus?: string; readyQty?: number } | null | undefined;
          if (!prevStatus?.woId || !prevStatus?.serialNumber) {
            return { success: false, message: 'بيانات استعادة الحالة غير مكتملة.' };
          }
          const woRes = await getCollection<WorkOrder>('work_orders');
          const allWos = woRes.data || [];
          const targetWo = allWos.find(w => String(w.id) === String(prevStatus.woId));
          if (!targetWo) return { success: false, message: 'أمر التصنيع غير موجود.' };

          const updatedItems = (targetWo.items || []).map((item: WorkOrderItem) => {
            if (item.serialNumber === prevStatus.serialNumber) {
              if (isBatchLine(item)) return withReadyQty(item, prevStatus.readyQty ?? 0);
              return { ...item, mfgStatus: prevStatus.mfgStatus };
            }
            return item;
          });
          const upRes = await bulkUpsert('work_orders', [{ ...targetWo, items: updatedItems }]);
          if (!upRes.success) throw new Error(upRes.error);
          window.dispatchEvent(new CustomEvent('shams-db-change', { detail: 'work_orders' }));
        }
      }

      // ── 2. Invoices Reversal ────────────────────────────────────────────────
      else if (table === 'invoices') {
        if (log.actionType === 'create') {
          // If invoice is final, release its products back to ready status in work orders
          const invRes = await getCollection<Invoice>('invoices');
          const targetInv = (invRes.data || []).find(i => String(i.id) === String(log.entityId));
          if (targetInv && targetInv.type === 'نهائية') {
            const sns = (targetInv.items || []).map((i: InvoiceItem) => i.serialNumber).filter((sn): sn is string => Boolean(sn));
            if (sns.length > 0) {
              const woRes = await getCollection<WorkOrder>('work_orders');
              const allWos = woRes.data || [];
              const updatedWos: WorkOrder[] = [];
              allWos.forEach(wo => {
                let changed = false;
                const newItems = (wo.items || []).map((wi: WorkOrderItem) => {
                  if (wi.serialNumber && !isBatchLine(wi) && sns.includes(wi.serialNumber)) {
                    changed = true;
                    return { ...wi, status: wi.mfgStatus || 'جاهز' };
                  }
                  return wi;
                });
                if (changed) updatedWos.push({ ...wo, items: newItems });
              });
              if (updatedWos.length > 0) {
                await bulkUpsert('work_orders', updatedWos);
                window.dispatchEvent(new CustomEvent('shams-db-change', { detail: 'work_orders' }));
              }
            }
          }

          const delRes = await bulkDelete('invoices', [log.entityId!]);
          if (!delRes.success) throw new Error(delRes.error);
          window.dispatchEvent(new CustomEvent('shams-db-change', { detail: 'invoices' }));
        }
        else if (log.actionType === 'edit') {
          const prevInv = log.previousState as Invoice | null | undefined;
          if (!prevInv) return { success: false, message: 'لا توجد بيانات سابقة محفوظة للفاتورة.' };
          const upRes = await bulkUpsert('invoices', [prevInv]);
          if (!upRes.success) throw new Error(upRes.error);
          window.dispatchEvent(new CustomEvent('shams-db-change', { detail: 'invoices' }));
        }
        else if (log.actionType === 'delete') {
          // Restore from deleted_invoices back to invoices
          const prevInv = log.previousState as Invoice | null | undefined;
          if (!prevInv) return { success: false, message: 'لا توجد بيانات سابقة محفوظة للفاتورة.' };
          await bulkDelete('deleted_invoices', [log.entityId!]);
          await bulkUpsert('invoices', [prevInv]);

          // If final invoice, re-mark products as sold
          if (prevInv.type === 'نهائية') {
            const sns = (prevInv.items || []).map((i: InvoiceItem) => i.serialNumber).filter((sn): sn is string => Boolean(sn));
            if (sns.length > 0) {
              const woRes = await getCollection<WorkOrder>('work_orders');
              const allWos = woRes.data || [];
              const updatedWos: WorkOrder[] = [];
              allWos.forEach(wo => {
                let changed = false;
                const newItems = (wo.items || []).map((wi: WorkOrderItem) => {
                  if (wi.serialNumber && !isBatchLine(wi) && sns.includes(wi.serialNumber)) {
                    changed = true;
                    return { ...wi, status: 'مباع' };
                  }
                  return wi;
                });
                if (changed) updatedWos.push({ ...wo, items: newItems });
              });
              if (updatedWos.length > 0) {
                await bulkUpsert('work_orders', updatedWos);
                window.dispatchEvent(new CustomEvent('shams-db-change', { detail: 'work_orders' }));
              }
            }
          }

          window.dispatchEvent(new CustomEvent('shams-db-change', { detail: 'invoices' }));
          window.dispatchEvent(new CustomEvent('shams-db-change', { detail: 'deleted_invoices' }));
        }
      }

      // ── 3. Shipping Orders Reversal ────────────────────────────────────────
      else if (table === 'shipping_orders') {
        if (!shippingAllowed) {
          return { success: false, message: 'ميزة أوامر النقل والشحن غير مفعلة في الباقة الحالية.' };
        }
        if (log.actionType === 'create') {
          const shpRes = await getCollection<ShippingOrder>('shipping_orders');
          const targetShp = (shpRes.data || []).find(s => String(s.id) === String(log.entityId));
          const nextSo = log.nextState as ShippingOrder | null | undefined;
          const itemsSource: ShippingOrderItem[] = targetShp?.items || nextSo?.items || [];
          const sns = itemsSource.map((i: ShippingOrderItem) => (i.serialNumber || i.sn)?.trim()).filter((sn): sn is string => Boolean(sn));
          if (sns.length > 0) {
            const woRes = await getCollection<WorkOrder>('work_orders');
            const allWos = woRes.data || [];
            const updatedWos: WorkOrder[] = [];
            allWos.forEach(wo => {
              let changed = false;
              const newItems = (wo.items || []).map((wi: WorkOrderItem) => {
                // What a batch shipped is counted from the shipping orders.
                const sn = isBatchLine(wi) ? undefined : wi.serialNumber?.trim();
                if (sn && sns.includes(sn)) {
                  changed = true;
                  const copy = { ...wi, shippingStatus: 'غير منقولة' };
                  delete copy.shippingOrderId;
                  delete copy.shippingOrderDate;
                  return copy;
                }
                return wi;
              });
              if (changed) updatedWos.push({ ...wo, items: newItems });
            });
            if (updatedWos.length > 0) {
              await bulkUpsert('work_orders', updatedWos);
              window.dispatchEvent(new CustomEvent('shams-db-change', { detail: 'work_orders' }));
            }
          }

          const delRes = await bulkDelete('shipping_orders', [log.entityId!]);
          if (!delRes.success) throw new Error(delRes.error);
          window.dispatchEvent(new CustomEvent('shams-db-change', { detail: 'shipping_orders' }));
        }
        else if (log.actionType === 'edit') {
          const prevSo = log.previousState as ShippingOrder | null | undefined;
          const nextSo = log.nextState as ShippingOrder | null | undefined;
          if (!prevSo) return { success: false, message: 'لا توجد بيانات سابقة محفوظة لأمر النقل.' };
          const upRes = await bulkUpsert('shipping_orders', [prevSo]);
          if (!upRes.success) throw new Error(upRes.error);

          // مزامنة حالة المنتجات في أوامر التصنيع مع الحالة السابقة لأمر النقل
          const prevSns = (prevSo.items || []).map((i: ShippingOrderItem) => (i.serialNumber || i.sn)?.trim()).filter((sn): sn is string => Boolean(sn));
          const nextSns = (nextSo?.items || []).map((i: ShippingOrderItem) => (i.serialNumber || i.sn)?.trim()).filter((sn): sn is string => Boolean(sn));
          const removedInRevert = nextSns.filter((s: string) => !prevSns.includes(s));

          const woRes = await getCollection<WorkOrder>('work_orders');
          const allWos = woRes.data || [];
          const updatedWos: WorkOrder[] = [];
          allWos.forEach(wo => {
            let changed = false;
            const newItems = (wo.items || []).map((wi: WorkOrderItem) => {
              // What a batch shipped is counted from the shipping orders.
                const sn = isBatchLine(wi) ? undefined : wi.serialNumber?.trim();
              if (sn && removedInRevert.includes(sn)) {
                changed = true;
                const copy = { ...wi, shippingStatus: 'غير منقولة' };
                delete copy.shippingOrderId;
                delete copy.shippingOrderDate;
                return copy;
              }
              if (sn && prevSns.includes(sn)) {
                changed = true;
                return {
                  ...wi,
                  shippingStatus: 'منقولة',
                  shippingOrderId: prevSo.id,
                  shippingOrderDate: prevSo.date
                };
              }
              return wi;
            });
            if (changed) updatedWos.push({ ...wo, items: newItems });
          });
          if (updatedWos.length > 0) {
            await bulkUpsert('work_orders', updatedWos);
            window.dispatchEvent(new CustomEvent('shams-db-change', { detail: 'work_orders' }));
          }

          window.dispatchEvent(new CustomEvent('shams-db-change', { detail: 'shipping_orders' }));
        }
        else if (log.actionType === 'delete') {
          const prevSo = log.previousState as ShippingOrder | null | undefined;
          if (!prevSo) return { success: false, message: 'لا توجد بيانات سابقة محفوظة لأمر النقل.' };
          await bulkUpsert('shipping_orders', [prevSo]);
          const sns = (prevSo.items || []).map((i: ShippingOrderItem) => (i.serialNumber || i.sn)?.trim()).filter((sn): sn is string => Boolean(sn));
          if (sns.length > 0) {
            const woRes = await getCollection<WorkOrder>('work_orders');
            const allWos = woRes.data || [];
            const updatedWos: WorkOrder[] = [];
            allWos.forEach(wo => {
              let changed = false;
              const newItems = (wo.items || []).map((wi: WorkOrderItem) => {
                // What a batch shipped is counted from the shipping orders.
                const sn = isBatchLine(wi) ? undefined : wi.serialNumber?.trim();
                if (sn && sns.includes(sn)) {
                  changed = true;
                  return { 
                    ...wi, 
                    shippingStatus: 'منقولة',
                    shippingOrderId: prevSo.id,
                    shippingOrderDate: prevSo.date
                  };
                }
                return wi;
              });
              if (changed) updatedWos.push({ ...wo, items: newItems });
            });
            if (updatedWos.length > 0) {
              await bulkUpsert('work_orders', updatedWos);
              window.dispatchEvent(new CustomEvent('shams-db-change', { detail: 'work_orders' }));
            }
          }
          window.dispatchEvent(new CustomEvent('shams-db-change', { detail: 'shipping_orders' }));
        }
      }

      // ── 4. Estimates & Other General Collections ───────────────────────────
      else {
        if (log.actionType === 'create') {
          const rawId = String(log.entityId);
          const candidateIds = Array.from(new Set([rawId, `${rawId}.0`, rawId.replace(/\.0$/, '')]));
          const delRes = await bulkDelete(table, candidateIds);
          if (!delRes.success) throw new Error(delRes.error);
          window.dispatchEvent(new CustomEvent('shams-db-change', { detail: table }));
        } else if (log.actionType === 'edit' || log.actionType === 'delete') {
          if (!log.previousState) return { success: false, message: 'لا توجد بيانات سابقة محفوظة للتراجع.' };
          const upRes = await bulkUpsert(table, [log.previousState]);
          if (!upRes.success) throw new Error(upRes.error);
          window.dispatchEvent(new CustomEvent('shams-db-change', { detail: table }));
        }
      }

      // ── 5. Mark the audit log entry as reverted ─────────────────────────────
      const revertedLog: AuditLogEntry = {
        ...log,
        isReverted: true,
        revertedAt: new Date().toISOString(),
        revertedBy: currentUser?.displayName || 'المدير'
      };

      setLogs(prev => prev.map(l => l.id === logId ? revertedLog : l));

      // ── 6. Log the reversal action itself for complete accountability ──────
      await logActivity({
        actionType: 'edit',
        entityType: log.entityType,
        entityId: log.entityId,
        title: `تراجع عن حركة "${log.title}"`,
        details: `تم إلغاء أثر الحركة (${log.id}) وإعادة الحالة السابقة بنجاح بواسطة: ${currentUser?.displayName || 'المدير'}`
      });

      return { success: true, message: `تم التراجع عن حركة "${log.title}" بنجاح!` };
    } catch (err: unknown) {
      console.error('Error during action reversal:', err);
      const message = err instanceof Error ? err.message : 'حدث خطأ غير متوقع';
      return { success: false, message: `فشل التراجع: ${message}` };
    }
  };

  const clearLogs = async (olderThanDays?: number) => {
    if (olderThanDays !== undefined && olderThanDays > 0) {
      const cutoffTime = Date.now() - (olderThanDays * 24 * 60 * 60 * 1000);
      setLogs(prev => prev.filter(log => new Date(log.timestamp).getTime() >= cutoffTime));
    } else {
      setLogs([]);
    }
  };

  return (
    <AuditLogContext.Provider value={{ logs, isLoading, logActivity, revertAction, clearLogs }}>
      {children}
    </AuditLogContext.Provider>
  );
};

export const useAuditLog = () => {
  const context = useContext(AuditLogContext);
  if (!context) {
    throw new Error('useAuditLog must be used within an AuditLogProvider');
  }
  return context;
};
