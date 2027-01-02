import { useState } from 'react';
import { formatShippingOrderId, persistShippingOrder } from '../services/shippingOrderService';
import { uploadStorageFiles } from '../../../api/storageApi';
import { useShippingCustomerSelect } from './useShippingCustomerSelect';
import { useFactoryProducts } from './useFactoryProducts';
import { useToast } from '../../../context/ToastContext';
import { useConfirm } from '../../../context/ConfirmContext';
import type {
  ShippingOrder,
  ShippingOrderItem,
  ShippingOrderDriver,
  Customer,
  WorkOrder,
  Invoice,
  AppUser,
} from '../types';
import { localDateTimeISO } from '../../../utils/localDate';
import type { CollectionSetter } from '../../../hooks/useDatabaseCollection';

export interface UseShippingOrderFormProps {
  shippingOrders: ShippingOrder[];
  setShippingOrders: React.Dispatch<React.SetStateAction<ShippingOrder[]>>;
  workOrders: WorkOrder[];
  setWorkOrders: React.Dispatch<React.SetStateAction<WorkOrder[]>>;
  invoices: Invoice[];
  currentUser: AppUser | null;
  users: AppUser[];
  customers: Customer[];
  setCustomers: CollectionSetter<Customer>;
  drivers: ShippingOrderDriver[];
  generateIdAsync: (type: string, prefix?: string) => Promise<string>;
  hasPermission: (resource: string, action: string) => boolean;
  handlePrintShippingOrder: (so: ShippingOrder) => void;
}

export function useShippingOrderForm({
  shippingOrders,
  setShippingOrders,
  workOrders,
  setWorkOrders,
  invoices,
  currentUser,
  users,
  customers,
  setCustomers,
  generateIdAsync,
  hasPermission,
  handlePrintShippingOrder,
}: UseShippingOrderFormProps) {
  const toast = useToast();
  const confirm = useConfirm();
  const [editingShippingOrder, setEditingShippingOrder] = useState<ShippingOrder | null>(null);
  const [isSavingShipping, setIsSavingShipping] = useState<boolean>(false);
  const [isUploadingAttachments, setIsUploadingAttachments] = useState<boolean>(false);

  const customerSelect = useShippingCustomerSelect({
    customers,
    setCustomers,
    editingShippingOrder,
    setEditingShippingOrder,
  });

  const factoryProducts = useFactoryProducts({
    editingShippingOrder,
    setEditingShippingOrder,
    workOrders,
    shippingOrders,
    invoices,
  });

  const handleAddNewRow = () => {
    const currentCust = (editingShippingOrder?.customerName || '').trim();
    const newRow: ShippingOrderItem = {
      serialNumber: `SN-${Date.now().toString().slice(-6)}`,
      desc: '',
      chassis: '',
      length: '',
      width: '',
      height: '',
      contents: '',
      customerName: currentCust,
    };
    setEditingShippingOrder((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        items: [...(prev.items || []), newRow],
      };
    });
  };

  const handleItemChange = (
    index: number,
    field: keyof ShippingOrderItem,
    value: string | number | undefined
  ) => {
    setEditingShippingOrder((prev) => {
      if (!prev || !prev.items) return prev;
      const newItems = [...prev.items];
      newItems[index] = {
        ...newItems[index],
        [field]: value,
      };
      return { ...prev, items: newItems };
    });
  };

  const openEditShippingOrder = (so: ShippingOrder) => {
    const matchingUser = users?.find(
      (u) => u.id === so.issuedBy?.id || u.displayName === so.issuedBy?.name
    );
    const issuedBy =
      so.issuedBy ||
      (matchingUser
        ? {
            id: matchingUser.id,
            name: matchingUser.displayName,
            jobTitle: matchingUser.jobTitle || 'مسؤول الحركة والتسليم',
            signature: matchingUser.signature || '',
            stamp: matchingUser.stamp || '',
          }
        : currentUser
        ? {
            id: currentUser.id,
            name: currentUser.displayName,
            jobTitle: currentUser.jobTitle || 'مسؤول الحركة والتسليم',
            signature: currentUser.signature || '',
            stamp: currentUser.stamp || '',
          }
        : undefined);

    const hasFactoryItems = (so.items || []).some((i) => {
      const sn = (i.serialNumber || i.sn)?.trim();
      return (
        i.workOrderId ||
        workOrders.some((wo) =>
          (wo.items || []).some(
            (wi) => (wi.serialNumber || wi.sn)?.trim() === sn
          )
        )
      );
    });

    const originalId = so.id;
    const targetCustomer = so.customerName || '';
    const formattedId = formatShippingOrderId(so.id, targetCustomer, so.date);

    setEditingShippingOrder({
      ...so,
      id: formattedId,
      _originalId: originalId,
      _isNew: false,
      _isCustomOrder:
        so._isCustomOrder !== undefined ? Boolean(so._isCustomOrder) : !hasFactoryItems,
      issuedBy,
      _originalSNs: (so.items || [])
        .map((i) => i.serialNumber)
        .filter((s): s is string => Boolean(s)),
      items: (so.items || []).map((i) => ({ ...i })),
      attachments: (so.attachments || []).map((a) => ({ ...a })),
    });
    factoryProducts.setShowAddProducts(false);
    factoryProducts.setProductSearch('');
  };

  const handleShippingOrderFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setIsUploadingAttachments(true);
    try {
      const { uploaded, errors } = await uploadStorageFiles(files, 'shipping', { imagesOnly: true });
      if (uploaded.length > 0) {
        setEditingShippingOrder((prev) =>
          prev ? { ...prev, attachments: [...(prev.attachments || []), ...uploaded] } : prev
        );
      }
      if (errors.length > 0) toast.error(`تعذر رفع بعض الصور:\n${errors.join('\n')}`);
    } finally {
      setIsUploadingAttachments(false);
      e.target.value = '';
    }
  };

  const removeShippingOrderAttachment = (index: number) => {
    setEditingShippingOrder((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        attachments: (prev.attachments || []).filter((_, i) => i !== index),
      };
    });
  };

  const handleCreateShippingOrder = async () => {
    if (!hasPermission('invoices', 'create')) {
      toast.error('ليس لديك صلاحية لإنشاء أوامر النقل.');
      return;
    }

    let newId = '';
    try {
      newId = await generateIdAsync('shp', '');
    } catch {
      newId = `shp-${Date.now().toString().slice(-6)}`;
    }

    const issuedBy = currentUser
      ? {
          id: currentUser.id,
          name: currentUser.displayName,
          jobTitle: currentUser.jobTitle || 'مسؤول الحركة والتسليم',
          signature: currentUser.signature || '',
          stamp: currentUser.stamp || '',
        }
      : undefined;

    setEditingShippingOrder({
      id: newId,
      _originalId: newId,
      _isNew: true,
      _isCustomOrder: false,
      date: localDateTimeISO(),
      driver: null,
      destination: '',
      customerName: '',
      items: [],
      attachments: [],
      issuedBy,
      _originalSNs: [],
    });
    factoryProducts.setShowAddProducts(true);
    factoryProducts.setProductSearch('');
  };

  const handleSaveShippingOrder = async () => {
    if (!editingShippingOrder) return;
    setIsSavingShipping(true);
    try {
      const { savedOrder, isNew } = await persistShippingOrder({
        editingShippingOrder,
        currentUser,
        workOrders,
        shippingOrders,
        invoices,
        setWorkOrders,
        setShippingOrders,
      });

      setEditingShippingOrder(null);
      toast.success('تم إنشاء وحفظ أمر النقل بنجاح');
      if (isNew) {
        const printNow = await confirm({
          title: 'طباعة أمر النقل',
          message: 'تم إنشاء وحفظ أمر النقل بنجاح! هل ترغب في طباعته الآن؟',
          confirmLabel: 'طباعة الآن',
          cancelLabel: 'لاحقاً',
          variant: 'primary',
        });
        if (printNow) {
          handlePrintShippingOrder(savedOrder);
        }
      }
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'خطأ غير معروف';
      console.error('Error saving shipping order:', err);
      toast.error(`حدث خطأ أثناء حفظ أمر النقل: ${errMsg}`);
    } finally {
      setIsSavingShipping(false);
    }
  };

  return {
    editingShippingOrder,
    setEditingShippingOrder,
    isSavingShipping,
    isUploadingAttachments,
    handleAddNewRow,
    handleItemChange,
    openEditShippingOrder,
    handleCreateShippingOrder,
    handleShippingOrderFileUpload,
    removeShippingOrderAttachment,
    handleSaveShippingOrder,
    customerSelect,
    factoryProducts,
  };
}
