import { isBatchLine } from '../../../config/productionBatch';
import { batchBuyers } from '../utils/batchShipping';
import { useState, useMemo } from 'react';
import { formatShippingOrderId } from '../services/shippingOrderService';
import { useToast } from '../../../context/ToastContext';
import type {
  ShippingOrder,
  ShippingOrderItem,
  AvailableFactoryProduct,
  WorkOrder,
  Invoice,
} from '../types';

export interface UseFactoryProductsProps {
  editingShippingOrder: ShippingOrder | null;
  setEditingShippingOrder: React.Dispatch<React.SetStateAction<ShippingOrder | null>>;
  workOrders: WorkOrder[];
  shippingOrders: ShippingOrder[];
  invoices: Invoice[];
}

export function useFactoryProducts({
  editingShippingOrder,
  setEditingShippingOrder,
  workOrders,
  shippingOrders,
  invoices,
}: UseFactoryProductsProps) {
  const toast = useToast();
  const [productSearch, setProductSearch] = useState('');
  const [showAddProducts, setShowAddProducts] = useState(false);

  const hasFactoryProductsInOrder = useMemo(() => {
    if (!editingShippingOrder || !editingShippingOrder.items || editingShippingOrder.items.length === 0) {
      return false;
    }
    return (editingShippingOrder.items || []).some((it) => {
      const sn = (it.serialNumber || it.sn)?.trim();
      return (
        it.workOrderId ||
        workOrders.some((wo) =>
          (wo.items || []).some(
            (wi) => (wi.serialNumber || wi.sn)?.trim() === sn
          )
        )
      );
    });
  }, [editingShippingOrder?.items, workOrders]);

  const availableFactoryProducts = useMemo(() => {
    if (!editingShippingOrder) return [];
    const currentSNs = new Set(
      (editingShippingOrder.items || [])
        .map((i) => (i.serialNumber || i.sn)?.trim())
        .filter(Boolean)
    );
    const otherShippedSNs = new Set(
      shippingOrders
        .filter((so) => so.id !== editingShippingOrder.id)
        .flatMap((so) => (so.items || []).map((i) => (i.serialNumber || i.sn)?.trim()))
        .filter(Boolean)
    );

    const list: AvailableFactoryProduct[] = [];
    workOrders.forEach((wo) => {
      (wo.items || []).forEach((item) => {
        const sn = (item.serialNumber || item.sn)?.trim();
        if (!sn) return;
        if (currentSNs.has(sn)) return;
        if (isBatchLine(item)) {
          for (const buyer of batchBuyers(item, invoices, shippingOrders, editingShippingOrder._originalId || editingShippingOrder.id)) {
            if (buyer.qty <= 0 || !buyer.name) continue;
            list.push({
              ...item,
              serialNumber: sn,
              workOrderId: wo.id,
              customerName: buyer.name,
              isReady: true,
              isSold: true,
              availableQty: buyer.qty,
            });
          }
          return;
        }
        if (otherShippedSNs.has(sn)) return;

        const isReady = item.mfgStatus === 'جاهز' || item.status === 'جاهز';
        if (!isReady) return;

        const finalInv = invoices.find(
          (inv) =>
            inv.type === 'نهائية' &&
            Array.isArray(inv.items) &&
            inv.items.some((x) => (x.serialNumber || x.sn)?.trim() === sn)
        );

        const isSold = Boolean(
          finalInv || item.status === 'مباع' || item.isSold === true || item.saleStatus === 'مباع'
        );
        if (!isSold) return;

        const customer = (finalInv?.customerName || item.customerName || wo.customerName || '').trim();
        if (!customer || customer === 'عميل غير محدد' || customer === 'غير محدد') return;

        list.push({
          ...item,
          serialNumber: sn,
          workOrderId: wo.id,
          customerName: customer,
          isReady: true,
          isSold: true,
          invoiceId: finalInv?.id,
        });
      });
    });

    return list;
  }, [workOrders, shippingOrders, invoices, editingShippingOrder?.id, editingShippingOrder?.items]);

  const filteredFactoryProducts = useMemo(() => {
    if (!editingShippingOrder) return [];

    const currentOrderCustomer = (editingShippingOrder.customerName || '').trim().toLowerCase();

    return availableFactoryProducts.filter((item) => {
      if (currentOrderCustomer && !editingShippingOrder._isCustomOrder) {
        const itemCust = (item.customerName || '').trim().toLowerCase();
        if (itemCust !== currentOrderCustomer) {
          return false;
        }
      }

      if (productSearch.trim()) {
        const q = productSearch.trim().toLowerCase();
        const matchSN = (item.serialNumber || '').toLowerCase().includes(q);
        const matchDesc = (item.desc || item.name || '').toLowerCase().includes(q);
        const matchChassis = (item.chassis || '').toLowerCase().includes(q);
        const matchCust = (item.customerName || '').toLowerCase().includes(q);
        if (!matchSN && !matchDesc && !matchChassis && !matchCust) return false;
      }

      return true;
    });
  }, [
    availableFactoryProducts,
    editingShippingOrder?.customerName,
    editingShippingOrder?._isCustomOrder,
    productSearch,
  ]);

  const handleAddFactoryProduct = (prod: AvailableFactoryProduct) => {
    if (!editingShippingOrder) return;
    if (editingShippingOrder._isCustomOrder) {
      toast.warning(
        '⚠️ أمر النقل الحالي في وضع "أمر نقل مخصص".\nلإضافة منتجات من المصنع، يرجى التبديل أولاً إلى وضع "منتجات المصنع المباعة".'
      );
      return;
    }

    const prodCustomer = (prod.customerName || '').trim();
    const currentCustomer = (editingShippingOrder.customerName || '').trim();

    if (currentCustomer && prodCustomer && currentCustomer.toLowerCase() !== prodCustomer.toLowerCase()) {
      toast.warning(
        `⚠️ لا يمكن إضافة هذا المنتج:\nأمر النقل مخصص للعميل (${currentCustomer})، بينما هذا المنتج مباع للعميل (${prodCustomer}).\n\nقواعد النظام تمنع شحن منتجات تخص أكثر من عميل واحد في نفس أمر النقل.`,
        6000
      );
      return;
    }

    const newItem: ShippingOrderItem = {
      serialNumber: prod.serialNumber,
      desc: prod.desc || prod.name || '',
      chassis: prod.chassis || '',
      length: String(prod.length || ''),
      width: String(prod.width || ''),
      height: String(prod.height || ''),
      contents: '',
      customerName: prodCustomer || currentCustomer,
      workOrderId: prod.workOrderId || '',
      ...(prod.availableQty === undefined ? {} : { qty: prod.availableQty, batchQty: prod.batchQty ?? undefined }),
    };

    const finalCustomer = currentCustomer || prodCustomer;
    const newId = formatShippingOrderId(editingShippingOrder.id, finalCustomer, editingShippingOrder.date);

    setEditingShippingOrder({
      ...editingShippingOrder,
      id: newId,
      customerName: finalCustomer,
      items: [...(editingShippingOrder.items || []), newItem],
    });
  };

  const handleDeleteProduct = (indexToRemove: number) => {
    if (!editingShippingOrder) return;
    if ((editingShippingOrder.items || []).length <= 1 && !editingShippingOrder._isNew) {
      toast.warning(
        'يجب أن يحتوي أمر النقل على منتج واحد على الأقل. لحذف أمر النقل بالكامل، استخدم زر الحذف من القائمة الرئيسية.'
      );
      return;
    }
    const updated = editingShippingOrder.items.filter((_, idx) => idx !== indexToRemove);
    const resetCustomer = updated.length === 0 && !editingShippingOrder._isCustomOrder;
    const finalCustomer = resetCustomer ? '' : editingShippingOrder.customerName;
    const newId = formatShippingOrderId(editingShippingOrder.id, finalCustomer, editingShippingOrder.date);
    setEditingShippingOrder({
      ...editingShippingOrder,
      id: newId,
      customerName: finalCustomer,
      items: updated,
    });
  };

  return {
    productSearch,
    setProductSearch,
    showAddProducts,
    setShowAddProducts,
    hasFactoryProductsInOrder,
    availableFactoryProducts,
    filteredFactoryProducts,
    handleAddFactoryProduct,
    handleDeleteProduct,
  };
}
