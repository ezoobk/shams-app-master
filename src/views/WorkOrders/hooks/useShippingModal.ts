import { useState } from 'react';
import type { Invoice, WorkOrder, WorkOrderItem, ShippingOrder, Driver, PrintData, User } from '../../../types';
import type { ShippingAttachmentItem } from '../types';
import { bulkUpsert, bulkDelete } from '../../../api/client';
import { uploadStorageFiles } from '../../../api/storageApi';
import { logAudit } from '../../../context/AuditLogContext';
import { useToast } from '../../../context/ToastContext';
import { useConfirm } from '../../../context/ConfirmContext';
import { isBatchLine } from '../../../config/productionBatch';
import { batchBuyers, shippableTo } from '../../Invoices/utils/batchShipping';
import { getItemStatus } from '../utils/workOrderHelpers';
import { localDateTimeISO } from '../../../utils/localDate';

export interface UseShippingModalProps {
  workOrders: WorkOrder[];
  setWorkOrders: React.Dispatch<React.SetStateAction<WorkOrder[]>>;
  shippingOrders: ShippingOrder[];
  setShippingOrders: React.Dispatch<React.SetStateAction<ShippingOrder[]>>;
  drivers: Driver[];
  currentUser?: User | null;
  generateIdAsync: (prefix: string, name?: string) => Promise<string>;
  setPrintData: (data: PrintData | null) => void;
  hasPermission: (module: string, action: string) => boolean;
  clearSelection: () => void;
  invoices: Invoice[];
}

export function useShippingModal({
  workOrders,
  setWorkOrders,
  shippingOrders,
  setShippingOrders,
  drivers,
  currentUser,
  generateIdAsync,
  setPrintData,
  hasPermission,
  clearSelection,
  invoices,
}: UseShippingModalProps) {
  const toast = useToast();
  const confirm = useConfirm();
  const [showShippingModal, setShowShippingModal] = useState(false);
  const [driverId, setDriverId] = useState('');
  const [destination, setDestination] = useState('');
  const [isUploadingAttachments, setIsUploadingAttachments] = useState(false);
  const [shippingCustomerName, setShippingCustomerName] = useState('');
  const [isSavingShipping, setIsSavingShipping] = useState(false);
  const [shippingContents, setShippingContents] = useState<{ [sn: string]: string }>({});
  /** Batch lines: pieces to load, as typed; the whole shippable quantity until then. */
  const [shippingQty, setShippingQty] = useState<Record<string, string>>({});
  const shippableQtyOf = (item: WorkOrderItem) => {
    if (shippingCustomerName.trim()) return shippableTo(batchBuyers(item, invoices, shippingOrders), shippingCustomerName);
    const { readyQty, soldQty, shippedQty } = getItemStatus(item, invoices, shippingOrders);
    return Math.max(0, Math.min(readyQty, soldQty) - shippedQty);
  };
  /** Who bought pieces that can go now, when the batch has several buyers. */
  const buyersNote = (item: WorkOrderItem) => {
    const buyers = batchBuyers(item, invoices, shippingOrders).filter((b) => b.qty > 0);
    return buyers.length > 1 ? `المشترون وما يمكن نقله لكل منهم: ${buyers.map((b) => `${b.name} (${b.qty})`).join('، ')}` : undefined;
  };
  const qtyToShip = (item: WorkOrderItem) => Number(shippingQty[item.serialNumber] ?? shippableQtyOf(item));
  const [shippingAttachments, setShippingAttachments] = useState<ShippingAttachmentItem[]>([]);
  const [includeAttachmentsInPrint, setIncludeAttachmentsInPrint] = useState(true);

  const handleShippingFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setIsUploadingAttachments(true);
    try {
      const { uploaded, errors } = await uploadStorageFiles(files, 'shipping', { imagesOnly: true });
      if (uploaded.length > 0) {
        setShippingAttachments((prev) => [
          ...prev,
          ...uploaded.map(({ name, type, data }) => ({ name, type, data })),
        ]);
      }
      if (errors.length > 0) toast.error(`تعذر رفع بعض الصور:\n${errors.join('\n')}`);
    } finally {
      setIsUploadingAttachments(false);
      e.target.value = '';
    }
  };

  const removeShippingAttachment = (index: number) => {
    setShippingAttachments((prev) => prev.filter((_, i) => i !== index));
  };

  const generateShippingOrder = async (selectedItemsForInvoice: string[]) => {
    if (!hasPermission('invoices', 'create')) {
      toast.error('ليس لديك صلاحية لإنشاء أمر نقل.');
      return;
    }

    const customerName = (shippingCustomerName || '').trim();
    if (!customerName || customerName.length < 2) {
      toast.warning('الرجاء كتابة اسم العميل أو الجهة المستلمة بشكل صحيح (حرفين على الأقل).');
      return;
    }

    if (!driverId) {
      toast.warning('الرجاء اختيار السائق / الناقل.');
      return;
    }
    const driver = drivers.find((d) => d.id === driverId);
    if (!driver) {
      toast.warning('بيانات السائق غير صالحة، يرجى إعادة اختياره من القائمة.');
      return;
    }

    const cleanDest = (destination || '').trim();
    if (!cleanDest || cleanDest.length < 2) {
      toast.warning('الرجاء كتابة الوجهة بشكل صحيح ومفصل (حرفين على الأقل).');
      return;
    }

    const itemsToShip = workOrders
      .flatMap((wo) => wo.items || [])
      .filter((item) => selectedItemsForInvoice.includes(item.serialNumber));
    if (itemsToShip.length === 0) {
      toast.warning('لم يتم العثور على أي منتجات صالحة للنقل.');
      return;
    }

    const badQty = itemsToShip.find((i) => {
      const qty = qtyToShip(i);
      return isBatchLine(i) && !(Number.isInteger(qty) && qty >= 1 && qty <= shippableQtyOf(i));
    });
    if (badQty && shippableQtyOf(badQty) === 0) {
      toast.warning(`لا كمية جاهزة من «${badQty.desc}» مباعة لهذا العميل ولم تُنقل.`);
      return;
    }
    if (badQty) {
      toast.warning(`كمية «${badQty.desc}» يجب أن تكون عدداً من 1 إلى ${shippableQtyOf(badQty)} (المباع الجاهز الذي لم يُنقل).`);
      return;
    }

    const unready = itemsToShip.filter((i) => !isBatchLine(i) && (i.mfgStatus || i.status) !== 'جاهز');
    if (unready.length > 0) {
      toast.warning(
        `⚠️ حماية النظام ومنع النقص:\nلا يمكن شحن المنتجات التالية لأنها غير جاهزة بعد:\n${unready
          .map((u) => `- ${u.desc} (${u.serialNumber})`)
          .join('\n')}`,
        6000
      );
      return;
    }

    const alreadyShipped = itemsToShip.filter(
      (i) =>
        !isBatchLine(i) &&
        (i.shippingStatus === 'منقولة' ||
          shippingOrders.some((so) =>
            (so.items || []).some(
              (x: { serialNumber?: string; sn?: string }) =>
                (x.serialNumber || x.sn)?.trim() === i.serialNumber?.trim()
            )
          ))
    );
    if (alreadyShipped.length > 0) {
      toast.warning(
        `⚠️ حماية النظام:\nالمنتجات التالية تم نقلها وشحنها مسبقاً:\n${alreadyShipped
          .map((a) => `- ${a.desc} (${a.serialNumber})`)
          .join('\n')}`,
        6000
      );
      return;
    }

    setIsSavingShipping(true);
    try {
      const newOrderId = await generateIdAsync('shp', customerName);

      const sanitizedItems = itemsToShip.map((item) => ({
        serialNumber: item.serialNumber,
        desc: item.desc || '',
        chassis: item.chassis || '',
        length: item.length || '',
        width: item.width || '',
        height: item.height || '',
        ...(isBatchLine(item) ? { qty: qtyToShip(item), batchQty: item.batchQty } : {}),
        contents: (shippingContents[item.serialNumber] || '').trim(),
        customerName: customerName,
        workOrderId: (item as { _woId?: string })._woId || '',
      }));

      const newOrder: ShippingOrder = {
        id: newOrderId,
        date: localDateTimeISO(),
        driver,
        destination: cleanDest,
        customerName,
        items: sanitizedItems,
        attachments: shippingAttachments,
        issuedBy: {
          id: currentUser?.id,
          name: currentUser?.displayName || 'المدير',
          jobTitle: currentUser?.jobTitle || 'مسؤول الحركة والتسليم',
          signature: currentUser?.signature || '',
          stamp: currentUser?.stamp || '',
        },
      };

      const updatedWOs = workOrders.map((wo) => {
        let hasChange = false;
        const newItems = (wo.items || []).map((item) => {
          if (!isBatchLine(item) && selectedItemsForInvoice.includes(item.serialNumber)) {
            hasChange = true;
            return {
              ...item,
              shippingStatus: 'منقولة',
              shippingOrderId: newOrderId,
              shippingOrderDate: newOrder.date,
            };
          }
          return item;
        });
        return hasChange ? { ...wo, items: newItems } : wo;
      });

      const shpRes = await bulkUpsert('shipping_orders', [newOrder]);
      if (!shpRes.success) throw new Error(shpRes.error || 'فشل حفظ أمر النقل على الخادم.');

      const affectedWos = updatedWOs.filter((wo) =>
        (wo.items || []).some((it) => !isBatchLine(it) && selectedItemsForInvoice.includes(it.serialNumber))
      );
      if (affectedWos.length > 0) {
        const woRes = await bulkUpsert('work_orders', affectedWos);
        if (!woRes.success)
          throw new Error(woRes.error || 'فشل ربط أمر النقل بأوامر التصنيع في قاعدة البيانات.');
      }

      setShippingOrders((prev) => [newOrder, ...prev.filter((s) => s.id !== newOrderId)]);
      setWorkOrders(updatedWOs);

      logAudit({
        actionType: 'create',
        entityType: 'أوامر النقل',
        entityId: newOrder.id,
        title: `إنشاء أمر نقل: ${newOrder.id}`,
        details: `السائق: ${driver?.name || '--'} | الوجهة: ${newOrder.destination} | العميل: ${customerName} | عدد البنود: ${sanitizedItems.length}`,
        targetCollection: 'shipping_orders',
        nextState: newOrder,
      });

      setPrintData({
        type: 'SHIPPING_ORDER',
        data: newOrder,
        excludeAttachments: !includeAttachmentsInPrint,
      });

      setShowShippingModal(false);
      clearSelection();
      setShippingAttachments([]);
      setShippingContents({});
      setShippingQty({});
      setDriverId('');
      setDestination('');
      setShippingCustomerName('');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      toast.error('⚠️ خطأ في إصدار أمر النقل:\n' + msg);
    } finally {
      setIsSavingShipping(false);
    }
  };

  const handleCancelShippingForProduct = async (item: {
    serialNumber: string;
    desc?: string;
    shippingOrderId?: string;
    batchQty?: number;
    _so?: ShippingOrder;
  }) => {
    if (!hasPermission('invoices', 'delete') && !hasPermission('workOrders', 'edit')) {
      toast.error('ليس لديك صلاحية لإلغاء أو تعديل أوامر النقل.');
      return;
    }

    const targetSo =
      item._so ||
      shippingOrders.find((s) =>
        (s.items || []).some(
          (x: { serialNumber?: string; sn?: string }) =>
            (x.serialNumber || x.sn)?.trim() === item.serialNumber?.trim()
        )
      );
    const soId = targetSo?.id || item.shippingOrderId || 'أمر النقل';

    const confirmed = await confirm({
      title: 'إلغاء أمر النقل',
      message: `هل أنت متأكد من إلغاء أمر النقل (${soId}) لهذا المنتج؟\n\nالمنتج: ${item.desc} (S/N: ${item.serialNumber})\n\nسيتم إرجاع ${isBatchLine(item) ? 'الكمية التي نقلها هذا الأمر' : 'حالة المنتج فوراً'} إلى "غير منقولة" في أوامر التصنيع وتحديث سجلات النقل.`,
      confirmLabel: 'إلغاء النقل',
      variant: 'danger',
    });
    if (!confirmed) return;

    try {
      const updatedWOs = workOrders.map((wo) => {
        let hasChange = false;
        const newItems = (wo.items || []).map((wi) => {
          if (!isBatchLine(wi) && wi.serialNumber === item.serialNumber) {
            hasChange = true;
            const copy = { ...wi, shippingStatus: 'غير منقولة' };
            delete copy.shippingOrderId;
            delete copy.shippingOrderDate;
            return copy;
          }
          return wi;
        });
        return hasChange ? { ...wo, items: newItems } : wo;
      });

      const targetWo = updatedWOs.find((wo) =>
        (wo.items || []).some((i) => !isBatchLine(i) && i.serialNumber === item.serialNumber)
      );
      if (targetWo) {
        const woRes = await bulkUpsert('work_orders', [targetWo]);
        if (!woRes.success) throw new Error(woRes.error || 'فشل تحديث أمر التصنيع');
      }
      setWorkOrders(updatedWOs);

      if (targetSo) {
        const remainingItems = (targetSo.items || []).filter(
          (i: { serialNumber?: string; sn?: string }) =>
            (i.serialNumber || i.sn)?.trim() !== item.serialNumber?.trim()
        );
        if (remainingItems.length === 0) {
          const delRes = await bulkDelete('shipping_orders', [targetSo.id]);
          if (!delRes.success) throw new Error(delRes.error || 'فشل حذف أمر النقل');
          setShippingOrders((prev) => prev.filter((s) => s.id !== targetSo.id));
          logAudit({
            actionType: 'delete',
            entityType: 'أوامر النقل',
            entityId: targetSo.id,
            title: `إلغاء وحذف أمر النقل: ${targetSo.id}`,
            details: `تم إلغاء شحن المنتج ${item.serialNumber} وحذف أمر النقل لخلوه من المنتجات`,
            targetCollection: 'shipping_orders',
            previousState: targetSo,
          });
        } else {
          const updatedSo = { ...targetSo, items: remainingItems };
          const upRes = await bulkUpsert('shipping_orders', [updatedSo]);
          if (!upRes.success) throw new Error(upRes.error || 'فشل تحديث أمر النقل');
          setShippingOrders((prev) => (prev.map((s) => (s.id === updatedSo.id ? updatedSo : s))));
          logAudit({
            actionType: 'edit',
            entityType: 'أوامر النقل',
            entityId: targetSo.id,
            title: `تعديل أمر النقل باستبعاد منتج: ${targetSo.id}`,
            details: `تم إلغاء شحن المنتج ${item.serialNumber} وإرجاعه إلى الورشة (غير منقولة)`,
            targetCollection: 'shipping_orders',
            previousState: targetSo,
            nextState: updatedSo,
          });
        }
      }

      window.dispatchEvent(new CustomEvent('shams-db-change', { detail: 'work_orders' }));
      window.dispatchEvent(new CustomEvent('shams-db-change', { detail: 'shipping_orders' }));
      toast.success('تم إلغاء الشحن بنجاح وإرجاع المنتج لحالة "غير منقولة".');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      toast.error('حدث خطأ أثناء إلغاء النقل: ' + msg);
    }
  };

  return {
    showShippingModal,
    driverId,
    destination,
    shippingCustomerName,
    isSavingShipping,
    isUploadingAttachments,
    shippingContents,
    shippingQty,
    setShippingQty,
    shippableQtyOf,
    buyersNote,
    shippingAttachments,
    includeAttachmentsInPrint,
    setShowShippingModal,
    setDriverId,
    setDestination,
    setShippingCustomerName,
    setShippingContents,
    setShippingAttachments,
    setIncludeAttachmentsInPrint,
    handleShippingFileUpload,
    removeShippingAttachment,
    generateShippingOrder,
    handleCancelShippingForProduct,
  };
}
