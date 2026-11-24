import { useMemo } from 'react';
import { useLocalStorage } from '../../../hooks/useLocalStorage';
import type { WorkOrder, Invoice, Customer, ShippingOrder } from '../../../types';
import { getItemStatus } from '../utils/workOrderHelpers';

export interface UseWorkOrdersSelectionProps {
  workOrders: WorkOrder[];
  invoices: Invoice[];
  shippingOrders: ShippingOrder[];
  customers: Customer[];
  currentUser?: { id?: string; displayName?: string; jobTitle?: string; signature?: string; stamp?: string };
  hasPermission: (module: string, action: string) => boolean;
  setEditingInvoice: (inv: unknown) => void;
  setActiveTab: (tab: string) => void;
  setTabStates: React.Dispatch<React.SetStateAction<Record<string, string>>>;
}

export function useWorkOrdersSelection({
  workOrders,
  invoices,
  shippingOrders,
  customers,
  currentUser,
  hasPermission,
  setEditingInvoice,
  setActiveTab,
  setTabStates,
}: UseWorkOrdersSelectionProps) {
  const [selectedItemsForInvoice, setSelectedItemsForInvoice] = useLocalStorage<string[]>(
    'wo_selectedItems',
    []
  );
  const [finalCustomer, setFinalCustomer] = useLocalStorage('wo_finalCustomer', '');

  const selectedItemsFull = useMemo(() => {
    return selectedItemsForInvoice
      .map((sn) => {
        let rawItem: { serialNumber?: string; desc?: string; customerName?: string; mfgStatus?: string; status?: string } | null = null;
        workOrders.some((wo) => {
          const found = (wo.items || []).find((i) => i.serialNumber === sn);
          if (found) {
            rawItem = found;
            return true;
          }
          return false;
        });
        if (!rawItem) return null;
        return { ...rawItem, ...getItemStatus(rawItem, invoices, shippingOrders) };
      })
      .filter(Boolean) as Array<{
      serialNumber?: string;
      desc?: string;
      customerName?: string;
      mfgStatus: string;
      saleStatus: string;
      shippingStatus: string;
      inv?: Invoice;
      so?: ShippingOrder;
    }>;
  }, [selectedItemsForInvoice, workOrders, invoices, shippingOrders]);

  const allUnsold =
    selectedItemsFull.length > 0 && selectedItemsFull.every((i) => i.saleStatus === 'غير مباعة');
  const allSold =
    selectedItemsFull.length > 0 && selectedItemsFull.every((i) => i.saleStatus === 'مباع');
  const mixedSaleStatus = selectedItemsFull.length > 0 && !allUnsold && !allSold;

  const handleSelectForInvoice = (serialNumber: string) => {
    setSelectedItemsForInvoice((prev) =>
      prev.includes(serialNumber) ? prev.filter((sn) => sn !== serialNumber) : [...prev, serialNumber]
    );
  };

  const clearSelection = () => setSelectedItemsForInvoice([]);

  const createFinalInvoice = () => {
    if (!hasPermission('invoices', 'create')) {
      alert('ليس لديك صلاحية لإصدار فاتورة نهائية.');
      return;
    }
    if (selectedItemsForInvoice.length === 0) {
      alert('الرجاء تحديد منتجات.');
      return;
    }
    const selectedItems = workOrders
      .flatMap((wo) => wo.items || [])
      .filter((item) => selectedItemsForInvoice.includes(item.serialNumber));
    if (selectedItems.some((i) => getItemStatus(i, invoices, shippingOrders).saleStatus === 'مباع')) {
      alert('لا يمكن إصدار فاتورة لمنتجات مباعة مسبقاً.');
      return;
    }
    if (!finalCustomer) {
      alert('الرجاء اختيار العميل.');
      return;
    }

    const itemsToInvoice: Array<Record<string, unknown>> = [];
    workOrders.forEach((wo) => {
      (wo.items || []).forEach((item) => {
        if (selectedItemsForInvoice.includes(item.serialNumber)) {
          itemsToInvoice.push({ ...item, requestedQty: 1, notes: '' });
        }
      });
    });

    const customer = customers.find((c) => c.id === finalCustomer);
    const subtotal = itemsToInvoice.reduce(
      (sum, item) => sum + (Number(item.sellPrice) || 0),
      0
    );
    const newInvoice = {
      isDraft: true,
      type: 'نهائية',
      customerName: customer?.name || finalCustomer,
      items: itemsToInvoice,
      total: subtotal,
      discount: 0,
      netTotal: subtotal,
      createdBy: currentUser
        ? {
            id: currentUser.id,
            name: currentUser.displayName,
            jobTitle: currentUser.jobTitle || 'مدير مبيعات',
            signature: currentUser.signature || '',
            stamp: currentUser.stamp || '',
          }
        : undefined,
    };

    setEditingInvoice(newInvoice);
    setSelectedItemsForInvoice([]);
    setFinalCustomer('');
    setActiveTab('invoices');
    setTabStates((prev) => ({ ...prev, invoices: 'edit_invoice' }));
  };

  const handleConfirmTechnicianInvoice = (data: {
    technicianName: string;
    specialty: string;
    items: Array<{ sellPrice?: number | string; requestedQty?: number | string }>;
    notes?: string;
  }) => {
    const subtotal = data.items.reduce(
      (sum, item) => sum + (Number(item.sellPrice) || 0) * (Number(item.requestedQty) || 1),
      0
    );
    const newInvoice = {
      isDraft: true,
      type: 'إنتاجية' as const,
      customerName: data.technicianName,
      items: data.items,
      total: subtotal,
      discount: 0,
      netTotal: subtotal,
      notes:
        data.notes || `مستحقات إنتاجية (${data.specialty}) للفني ${data.technicianName}`,
      createdBy: currentUser
        ? {
            id: currentUser.id,
            name: currentUser.displayName,
            jobTitle: currentUser.jobTitle || 'مدير مالي / تشغيل',
            signature: currentUser.signature || '',
            stamp: currentUser.stamp || '',
          }
        : undefined,
    };

    setEditingInvoice(newInvoice);
    setSelectedItemsForInvoice([]);
    setActiveTab('invoices');
    setTabStates((prev) => ({ ...prev, invoices: 'edit_invoice' }));
  };

  return {
    selectedItemsForInvoice,
    finalCustomer,
    selectedItemsFull,
    allUnsold,
    allSold,
    mixedSaleStatus,
    setSelectedItemsForInvoice,
    setFinalCustomer,
    handleSelectForInvoice,
    clearSelection,
    createFinalInvoice,
    handleConfirmTechnicianInvoice,
  };
}
