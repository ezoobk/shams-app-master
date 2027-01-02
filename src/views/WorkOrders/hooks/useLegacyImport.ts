import { useState } from 'react';
import { useToast } from '../../../context/ToastContext';
import type { WorkOrder, Invoice } from '../../../types';
import type { LegacyWorkOrderRow } from '../types';
import { localDateTimeISO } from '../../../utils/localDate';

export interface UseLegacyImportProps {
  setWorkOrders: React.Dispatch<React.SetStateAction<WorkOrder[]>>;
  setInvoices: React.Dispatch<React.SetStateAction<Invoice[]>>;
  generateId: (prefix: string, name?: string) => string;
  generateIdAsync: (prefix: string, name?: string) => Promise<string>;
  hasPermission: (module: string, action: string) => boolean;
}

const createEmptyLegacyRow = (): LegacyWorkOrderRow => ({
  id: Date.now() + Math.random(),
  serialNumber: '',
  desc: '',
  chassis: '',
  length: '',
  width: '',
  height: '',
  sellPrice: '',
  mfgStatus: 'جاهز',
  isSold: false,
  customerName: '',
});

export function useLegacyImport({
  setWorkOrders,
  setInvoices,
  generateId,
  generateIdAsync,
  hasPermission,
}: UseLegacyImportProps) {
  const toast = useToast();
  const [showLegacyImportModal, setShowLegacyImportModal] = useState(false);
  const [legacyItems, setLegacyItems] = useState<LegacyWorkOrderRow[]>([createEmptyLegacyRow()]);

  const addLegacyRow = () => {
    setLegacyItems((prev) => [...prev, createEmptyLegacyRow()]);
  };

  const removeLegacyRow = (id: number) => {
    setLegacyItems((prev) => prev.filter((i) => i.id !== id));
  };

  const updateLegacyRow = (id: number, field: keyof LegacyWorkOrderRow, value: unknown) => {
    setLegacyItems((prev) =>
      prev.map((item) => (item.id === id ? { ...item, [field]: value } : item))
    );
  };

  const handleSaveLegacyItems = async () => {
    if (!hasPermission('workOrders', 'create')) {
      toast.error('ليس لديك صلاحية لإضافة أوامر عمل أو أرصدة افتتاحية.');
      return;
    }
    const validItems = legacyItems.filter((i) => i.serialNumber && i.desc);
    if (validItems.length === 0) {
      toast.warning('الرجاء إدخال رقم تصنيع ووصف لمنتج واحد على الأقل.');
      return;
    }

    const hasInvalidSold = validItems.some((i) => i.isSold && !i.customerName);
    if (hasInvalidSold) {
      toast.warning('يجب تحديد اسم الزبون للمنتجات المباعة.');
      return;
    }

    const newWoItems = validItems.map((i) => ({
      serialNumber: i.serialNumber,
      desc: i.desc,
      chassis: i.chassis || '-',
      length: Number(i.length) || 0,
      width: Number(i.width) || 0,
      height: Number(i.height) || 0,
      sellPrice: Number(i.sellPrice) || 0,
      status: i.isSold ? 'مباع' : i.mfgStatus,
      mfgStatus: i.mfgStatus,
      shippingStatus: 'غير منقولة',
      notes: 'رصيد افتتاحي',
      materials: [],
    }));

    const soldItems = validItems.filter((i) => i.isSold);
    const customers = [...new Set(soldItems.map((i) => i.customerName))];
    // Numbers come from the server before anything is saved, so a refused number saves nothing.
    const invoiceIds: string[] = [];
    try {
      for (const cust of customers) invoiceIds.push(await generateIdAsync('invF', cust));
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذر حجز رقم الفاتورة.');
      return;
    }

    const newWo: WorkOrder = {
      id: generateId('wo'),
      date: localDateTimeISO(),
      items: newWoItems,
      notes: 'أرصدة افتتاحية - جرد',
    };

    setWorkOrders((prev) => [newWo, ...prev]);

    const newInvoices: Invoice[] = customers.map((cust, idx) => {
      const custItems = soldItems.filter((i) => i.customerName === cust);
      const subtotal = custItems.reduce((sum, item) => sum + (Number(item.sellPrice) || 0), 0);
      return {
        id: invoiceIds[idx],
        date: localDateTimeISO(),
        type: 'نهائية',
        customerName: cust,
        items: custItems.map((i) => ({
          serialNumber: i.serialNumber,
          desc: i.desc,
          chassis: i.chassis,
          sellPrice: Number(i.sellPrice) || 0,
          requestedQty: 1,
        })),
        total: subtotal,
        discount: 0,
        netTotal: subtotal,
        payments: [],
        notes: 'رصيد افتتاحي مدخل يدوياً',
      };
    });

    if (newInvoices.length > 0) {
      setInvoices((prev) => [...newInvoices, ...prev]);
    }

    toast.success('تم إدخال الأرصدة الافتتاحية بنجاح!');
    setShowLegacyImportModal(false);
    setLegacyItems([createEmptyLegacyRow()]);
  };

  return {
    showLegacyImportModal,
    legacyItems,
    setShowLegacyImportModal,
    setLegacyItems,
    addLegacyRow,
    removeLegacyRow,
    updateLegacyRow,
    handleSaveLegacyItems,
  };
}
