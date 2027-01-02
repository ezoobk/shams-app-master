import { isBatchLine } from '../../../config/productionBatch';
import { batchBuyers, shippableTo } from '../utils/batchShipping';
import { bulkUpsert, bulkDelete } from '../../../api/client';
import { logAudit } from '../../../context/AuditLogContext';
import type { ShippingOrder, WorkOrder, Invoice, AppUser, ShippingOrderItem } from '../types';

export function formatShippingOrderId(currentId: string, customerName: string, dateStr?: string): string {
  if (!currentId) return '';
  const safeCustomerClean = (customerName || '').replace(/[/\\:*?"<>|]/g, '').trim();
  const year = dateStr ? new Date(dateStr).getFullYear() : new Date().getFullYear();

  const m = String(currentId).match(/^Ref-(\d+)-SHP(?:-(.*?))?-(\d{4})$/i);
  if (m) {
    const seq = m[1].padStart(3, '0');
    const targetYear = m[3] || year;
    if (safeCustomerClean) {
      return `Ref-${seq}-SHP-${safeCustomerClean}-${targetYear}`.replace(/--+/g, '-');
    }
    return `Ref-${seq}-SHP-${targetYear}`;
  }

  return currentId;
}

export function validateShippingOrder(
  order: ShippingOrder,
  workOrders: WorkOrder[],
  invoices: Invoice[],
  shippingOrders: ShippingOrder[] = []
): string | null {
  if (!order.destination || !order.destination.trim()) {
    return 'الرجاء كتابة الوجهة بشكل صحيح';
  }
  if (!order.driver && !order.driverName) {
    return 'الرجاء اختيار السائق / الناقل';
  }
  if (!order.items || order.items.length === 0) {
    return 'يجب أن يحتوي أمر النقل على منتج واحد على الأقل في الجدول';
  }
  const customerName = (order.customerName || '').trim();
  if (!customerName || customerName.length < 2) {
    return 'الرجاء تحديد العميل بشكل صحيح (اختر منتجاً مباعاً ليتم ربط وتحديد العميل تلقائياً، أو اكتب واقتنص اسم العميل في أمر النقل المخصص)';
  }

  for (let i = 0; i < order.items.length; i++) {
    const item = order.items[i];
    if (!item.desc || !item.desc.trim()) {
      return `يرجى كتابة وصف أو اسم المنتج في السطر رقم (${i + 1}) في جدول المنتجات`;
    }
  }

  const uniqueCustomers = new Set(
    (order.items || [])
      .map((i) => (i.customerName || '').trim().toLowerCase())
      .filter(Boolean)
  );
  if (uniqueCustomers.size > 1) {
    return '⚠️ لا يمكن حفظ أمر النقل:\nيحتوي أمر النقل على منتجات تابعة لزبائن مختلفين. يجب أن تخص كل المنتجات عميلاً واحداً فقط.';
  }

  const badQty = order.items.find((it) => it.qty !== undefined && !(Number(it.qty) > 0));
  if (badQty) return `اكتب كمية «${badQty.desc}» أكبر من صفر.`;

  for (const it of order.items || []) {
    const sn = (it.serialNumber || it.sn)?.trim();
    if (!sn) continue;
    const factoryItem = workOrders
      .flatMap((wo) => wo.items || [])
      .find((wi) => (wi.serialNumber || wi.sn)?.trim() === sn);
    if (factoryItem && isBatchLine(factoryItem)) {
      const buyers = batchBuyers(factoryItem, invoices, shippingOrders, order._originalId || order.id);
      const most = shippableTo(buyers, customerName);
      const qty = order.items.filter((x) => (x.serialNumber || x.sn)?.trim() === sn).reduce((s, x) => s + (Number(x.qty) || 1), 0);
      if (!Number.isInteger(qty)) return `كمية «${it.desc || sn}» يجب أن تكون عدداً صحيحاً.`;
      if (qty > most) return `المتاح للنقل من الدفعة «${it.desc || sn}» إلى (${customerName}) هو ${most}: المباع له والجاهز الذي لم يُنقل.`;
    } else if (factoryItem) {
      const finalInv = invoices.find(
        (inv) =>
          inv.type === 'نهائية' &&
          Array.isArray(inv.items) &&
          inv.items.some((x) => (x.serialNumber || x.sn)?.trim() === sn)
      );
      const realCustomer = (finalInv?.customerName || factoryItem.customerName || '').trim();
      if (realCustomer && realCustomer.toLowerCase() !== customerName.toLowerCase()) {
        return `❌ حماية صارمة لمنع التلاعب:\nالمنتج (${it.desc || sn}) مسجل ومباع في المصنع للعميل (${realCustomer})، بينما أمر النقل موجه للعميل (${customerName}).\n\nلا يمكن حفظ أمر النقل لعميل غير المشتري الحقيقي المسجل في الفاتورة.`;
      }
      if (order._isCustomOrder) {
        return `❌ حماية النظام:\nلا يمكن حفظ أمر نقل "مخصص" يحتوي على منتجات مصنع مباعة (${it.desc || sn}). منتجات المصنع يجب أن تشحن بأمر نقل منتجات مصنع بالزبون الأصلي.`;
      }
    }
  }

  return null;
}

export interface SaveShippingOrderParams {
  editingShippingOrder: ShippingOrder;
  currentUser: AppUser | null;
  workOrders: WorkOrder[];
  shippingOrders: ShippingOrder[];
  invoices: Invoice[];
  setWorkOrders: React.Dispatch<React.SetStateAction<WorkOrder[]>>;
  setShippingOrders: React.Dispatch<React.SetStateAction<ShippingOrder[]>>;
}

export async function persistShippingOrder({
  editingShippingOrder,
  currentUser,
  workOrders,
  shippingOrders,
  invoices,
  setWorkOrders,
  setShippingOrders,
}: SaveShippingOrderParams): Promise<{ savedOrder: ShippingOrder; isNew: boolean }> {
  const validationError = validateShippingOrder(editingShippingOrder, workOrders, invoices, shippingOrders);
  if (validationError) {
    throw new Error(validationError);
  }

  const customerName = (editingShippingOrder.customerName || '').trim();
  const originalSNs: string[] = (editingShippingOrder._originalSNs || []).map((s) => s.trim());
  const currentSNs: string[] = (editingShippingOrder.items || [])
    .map((i) => (i.serialNumber || i.sn)?.trim())
    .filter((s): s is string => Boolean(s));

  const removedSNs = originalSNs.filter((sn) => !currentSNs.includes(sn));
  const addedSNs = currentSNs.filter((sn) => !originalSNs.includes(sn));

  const finalId = formatShippingOrderId(editingShippingOrder.id, customerName, editingShippingOrder.date);
  const originalId = editingShippingOrder._originalId || editingShippingOrder.id;
  const isIdChanged = Boolean(originalId && originalId !== finalId);

  let updatedWOs = workOrders;
  if (removedSNs.length > 0 || addedSNs.length > 0 || isIdChanged) {
    updatedWOs = workOrders.map((wo) => {
      let changed = false;
      const newWoItems = (wo.items || []).map((wi) => {
        if (isBatchLine(wi)) return wi;
        const sn = wi.serialNumber?.trim();
        if (sn && removedSNs.includes(sn)) {
          changed = true;
          const copy = { ...wi, shippingStatus: 'غير منقولة' };
          delete copy.shippingOrderId;
          delete copy.shippingOrderDate;
          return copy;
        }
        if (sn && addedSNs.includes(sn)) {
          changed = true;
          return {
            ...wi,
            shippingStatus: 'منقولة',
            shippingOrderId: finalId,
            shippingOrderDate: editingShippingOrder.date,
          };
        }
        if (isIdChanged && wi.shippingOrderId === originalId) {
          changed = true;
          return { ...wi, shippingOrderId: finalId };
        }
        return wi;
      });
      return changed ? { ...wo, items: newWoItems } : wo;
    });
  }

  const sanitizedItems: ShippingOrderItem[] = (editingShippingOrder.items || []).map((it, idx) => ({
    ...it,
    desc: (it.desc || '').trim(),
    serialNumber: (it.serialNumber || '').trim() || `SN-${Date.now().toString().slice(-6)}-${idx + 1}`,
    chassis: (it.chassis || '').trim(),
    length: String(it.length || '').trim(),
    width: String(it.width || '').trim(),
    height: String(it.height || '').trim(),
    contents: (it.contents || '').trim(),
    ...(it.qty === undefined ? {} : { qty: Number(it.qty) }),
    customerName: customerName,
  }));

  const orderToSave: ShippingOrder = {
    ...editingShippingOrder,
    id: finalId,
    customerName,
    items: sanitizedItems,
  };
  const isNew = Boolean(orderToSave._isNew);
  delete orderToSave._originalSNs;
  delete orderToSave._isNew;
  delete orderToSave._originalId;

  if (!orderToSave.issuedBy && currentUser) {
    orderToSave.issuedBy = {
      id: currentUser.id,
      name: currentUser.displayName,
      jobTitle: currentUser.jobTitle || 'مسؤول الحركة والتسليم',
      signature: currentUser.signature || '',
      stamp: currentUser.stamp || '',
    };
  }

  const shpRes = await bulkUpsert('shipping_orders', [orderToSave]);
  if (!shpRes.success) {
    throw new Error(shpRes.error || 'فشل حفظ أمر النقل في قاعدة البيانات');
  }

  if (isIdChanged && !isNew) {
    await bulkDelete('shipping_orders', [originalId]);
  }

  if (removedSNs.length > 0 || addedSNs.length > 0 || isIdChanged) {
    const affectedWos = updatedWOs.filter((wo) =>
      (wo.items || []).some(
        (it) =>
          (it.serialNumber && removedSNs.includes(it.serialNumber)) ||
          (it.serialNumber && addedSNs.includes(it.serialNumber)) ||
          it.shippingOrderId === finalId
      )
    );
    if (affectedWos.length > 0) {
      await bulkUpsert('work_orders', affectedWos);
    }
    setWorkOrders(updatedWOs);
  }

  if (isNew) {
    setShippingOrders([
      orderToSave,
      ...shippingOrders.filter((s) => s.id !== orderToSave.id && s.id !== originalId),
    ]);
    logAudit({
      actionType: 'create',
      entityType: 'أوامر النقل',
      entityId: orderToSave.id,
      title: `إنشاء أمر نقل: ${orderToSave.id}`,
      details: `السائق: ${orderToSave.driver?.name || orderToSave.driverName || '--'} | الوجهة: ${
        orderToSave.destination
      } | العميل: ${orderToSave.customerName || '--'} | عدد البنود: ${orderToSave.items?.length || 0}`,
      targetCollection: 'shipping_orders',
      nextState: orderToSave,
    });
  } else {
    setShippingOrders(
      shippingOrders.map((so) =>
        so.id === originalId || so.id === orderToSave.id ? orderToSave : so
      )
    );
    const prevSo = shippingOrders.find((s) => s.id === originalId || s.id === orderToSave.id);
    logAudit({
      actionType: 'edit',
      entityType: 'أوامر النقل',
      entityId: orderToSave.id,
      title: `تعديل أمر نقل: ${orderToSave.id}`,
      details: `السائق: ${orderToSave.driver?.name || orderToSave.driverName || '--'} | الوجهة: ${
        orderToSave.destination
      } | عدد البنود: ${orderToSave.items?.length || 0}`,
      targetCollection: 'shipping_orders',
      previousState: prevSo,
      nextState: orderToSave,
    });
  }

  return { savedOrder: orderToSave, isNew };
}
