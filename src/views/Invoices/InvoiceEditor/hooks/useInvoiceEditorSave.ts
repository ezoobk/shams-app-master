import { useState } from 'react';
import { apiCalculateInvoice, bulkUpsert } from '../../../../api/client';
import { lookalikeParties, lookalikeQuestion, partyLinkNotice, withPartyLink } from '../../../../config/partyLinks';
import { logAudit } from '../../../../context/AuditLogContext';
import { useCustomers } from '../../../../context/CustomersContext';
import { useInvoices } from '../../../../context/InvoicesContext';
import { useSettings } from '../../../../context/SettingsContext';
import { useToast } from '../../../../context/ToastContext';
import { useWorkOrders } from '../../../../context/WorkOrdersContext';
import type { Invoice } from '../../../../types';
import { copyableInvoiceItems } from '../utils/invoiceEditorMath';
import { formatCurrency } from '../../../../utils/formatters';
import { localDateTimeISO } from '../../../../utils/localDate';
import { useConfirm } from '../../../../context/ConfirmContext';
import { isBatchLine } from '../../../../config/productionBatch';
import { batchLimits, batchQtyProblem } from '../utils/batchInvoiceLines';
import { findInProduction, inProductionMessage } from '../utils/inProductionCheck';

export interface UseInvoiceEditorSaveParams {
  inv: Invoice;
  editingInvoice: Invoice;
  closeEditor: () => void;
}

export function useInvoiceEditorSave({ inv, editingInvoice, closeEditor }: UseInvoiceEditorSaveParams) {
  const { invoices, setInvoices } = useInvoices();
  const { customers } = useCustomers();
  const { workOrders, setWorkOrders } = useWorkOrders();
  const confirm = useConfirm();
  const { generateIdAsync } = useSettings();
  const toast = useToast();

  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const saveChanges = async (asNewBranch: boolean) => {
    // "Save as new" copies the invoice except serial-numbered factory products: one product can only
    // be sold once, and the original invoice keeps it.
    const copyItems = asNewBranch ? copyableInvoiceItems(inv.items) : inv.items;
    const droppedSerialItems = inv.items.length - copyItems.length;
    if (asNewBranch && copyItems.length === 0) {
      toast.warning('كل بنود هذه الفاتورة منتجات بأرقام تسلسلية، فلا يمكن نسخها في فاتورة جديدة.');
      return;
    }
    if (inv.items.length === 0) {
      toast.warning('لا يمكن حفظ فاتورة فارغة.');
      return;
    }
    if (!inv.customerName) {
      toast.warning('يجب تحديد اسم الزبون.');
      return;
    }
    const savedAs = editingInvoice.isDraft ? '' : (editingInvoice.customerName || '').trim();
    const registersName = inv.type === 'نهائية' && !inv.customerId && savedAs !== inv.customerName.trim();
    const lookalikes = registersName ? lookalikeParties(inv.customerName, customers) : [];
    if (lookalikes.length > 0 && !(await confirm(lookalikeQuestion('customer', inv.customerName, lookalikes)))) return;
    if (inv.type === 'نهائية') {
      // Products this save sells for the first time; warn when some are still being made.
      const alreadyHere = new Set(
        (editingInvoice.isDraft || asNewBranch ? [] : editingInvoice.items).map((i) => i.serialNumber)
      );
      const newlySold = copyItems
        .map((i) => i.serialNumber)
        .filter((sn): sn is string => Boolean(sn) && !alreadyHere.has(sn));
      const limits = batchLimits(workOrders, invoices, editingInvoice.isDraft || asNewBranch ? undefined : editingInvoice.id);
      const overBatch = batchQtyProblem(copyItems, limits);
      if (overBatch) {
        toast.warning(overBatch);
        return;
      }
      // Batch quantities already on the saved invoice were confirmed then.
      const saved = editingInvoice.isDraft || asNewBranch ? [] : editingInvoice.items;
      const newQty = copyItems.filter(
        (i) => !saved.some((o) => o.serialNumber === i.serialNumber && (Number(o.requestedQty) || 1) >= (Number(i.requestedQty) || 1))
      );
      const notReady = findInProduction(newlySold, workOrders, { lines: newQty, limits });
      if (
        notReady.length > 0 &&
        !(await confirm({
          title: 'منتجات لم تجهز بعد',
          message: inProductionMessage(notReady),
          confirmLabel: 'حفظ الفاتورة',
          cancelLabel: 'رجوع',
          variant: 'primary',
        }))
      )
        return;
    }
    setIsSaving(true);
    setSaveError(null);

    try {
      const mappedItems = (copyItems || []).map((item) => ({
        sellPrice: Number(item.sellPrice) || 0,
        requestedQty: Number(item.requestedQty) || 1,
        desc: item.desc,
        serialNumber: item.serialNumber,
      }));
      const dType: 'percent' | 'fixed' = inv.discountType === 'percent' ? 'percent' : 'fixed';
      const dVal = Math.max(
        0,
        Number(dType === 'percent' ? (inv.discountValue ?? inv.discount) : inv.discount) || 0
      );

      const calcRes = await apiCalculateInvoice({ items: mappedItems, discountType: dType, discountValue: dVal });
      if (!calcRes.success || !calcRes.data) {
        throw new Error(calcRes.error || 'تعذر التحقق من إجمالي الفاتورة عبر الخادم قبل الحفظ.');
      }

      let finalInvoiceData: Invoice = {
        ...inv,
        items: copyItems,
        total: calcRes.data.subtotal,
        discount: calcRes.data.discount,
        netTotal: calcRes.data.netTotal,
      };

      if (asNewBranch || inv.isDraft || !finalInvoiceData.id) {
        if (finalInvoiceData.isDraft) delete finalInvoiceData.isDraft;
        // A new invoice starts unpaid; payment fields belong to the original.
        delete finalInvoiceData.paidAmount;
        delete finalInvoiceData.remainingAmount;
        delete finalInvoiceData.deletedAt;
        const targetType = inv.type === 'مبدئية' ? 'invP' : inv.type === 'إنتاجية' ? 'invTech' : 'invF';
        finalInvoiceData.id = await generateIdAsync(targetType, inv.customerName);
        finalInvoiceData.date = localDateTimeISO();
      }

      const upsertRes = await bulkUpsert('invoices', [finalInvoiceData]);
      if (!upsertRes.success) {
        throw new Error(upsertRes.error || 'فشل حفظ الفاتورة على الخادم الرئيسي.');
      }
      const customerNotice = partyLinkNotice('customer', finalInvoiceData, upsertRes);
      finalInvoiceData = withPartyLink('customer', finalInvoiceData, upsertRes);

      if (asNewBranch || inv.isDraft) {
        logAudit({
          actionType: 'create',
          entityType: 'فواتير المبيعات',
          entityId: finalInvoiceData.id,
          title: `إنشاء فاتورة ${finalInvoiceData.type}: ${finalInvoiceData.id}`,
          details: `العميل: ${finalInvoiceData.customerName || '--'} | الإجمالي: ${finalInvoiceData.totalAmount ? formatCurrency(finalInvoiceData.totalAmount) : '--'} د.ل | عدد البنود: ${finalInvoiceData.items?.length || 0}`,
          targetCollection: 'invoices',
          nextState: finalInvoiceData,
        });
        setInvoices((prev) => [finalInvoiceData, ...prev.filter((i) => i.id !== finalInvoiceData.id)]);
      } else {
        logAudit({
          actionType: 'edit',
          entityType: 'فواتير المبيعات',
          entityId: finalInvoiceData.id,
          title: `تعديل فاتورة ${finalInvoiceData.type}: ${finalInvoiceData.id}`,
          details: `العميل: ${finalInvoiceData.customerName || '--'} | الإجمالي: ${finalInvoiceData.totalAmount ? formatCurrency(finalInvoiceData.totalAmount) : '--'} د.ل | عدد البنود: ${finalInvoiceData.items?.length || 0}`,
          targetCollection: 'invoices',
          previousState: editingInvoice,
          nextState: finalInvoiceData,
        });
        setInvoices((prev) => prev.map((i) => (i.id === inv.id ? finalInvoiceData : i)));
      }

      if (inv.type === 'نهائية') {
        // A copy never touches the original invoice's products.
        const originalSNs = (editingInvoice.isDraft || asNewBranch ? [] : editingInvoice.items)
          .map((i) => i.serialNumber)
          .filter((sn): sn is string => Boolean(sn));
        const currentSNs = finalInvoiceData.items
          .map((i) => i.serialNumber)
          .filter((sn): sn is string => Boolean(sn));
        const toReady = originalSNs.filter((sn) => !currentSNs.includes(sn));
        const toSold = currentSNs.filter((sn) => !originalSNs.includes(sn));

        if (toReady.length > 0 || toSold.length > 0) {
          setWorkOrders((prev) =>
            prev.map((wo) => {
              let changed = false;
              const newWoItems = wo.items.map((wi) => {
                // Sold pieces of a batch are counted from the invoices.
                if (isBatchLine(wi)) return wi;
                if (toReady.includes(wi.serialNumber)) {
                  changed = true;
                  return { ...wi, status: wi.mfgStatus || (wi.status === 'جاهز' ? 'جاهز' : 'قيد التصنيع') };
                }
                if (toSold.includes(wi.serialNumber)) {
                  changed = true;
                  return {
                    ...wi,
                    status: 'مباع',
                    mfgStatus: wi.mfgStatus || (wi.status === 'جاهز' ? 'جاهز' : 'قيد التصنيع'),
                  };
                }
                return wi;
              });
              return changed ? { ...wo, items: newWoItems } : wo;
            })
          );
        }
      }

      if (customerNotice) toast.success(customerNotice);
      if (asNewBranch) {
        toast.success(
          `تم حفظ نسخة جديدة برقم ${finalInvoiceData.id}${
            droppedSerialItems > 0 ? `، دون ${droppedSerialItems} منتج برقم تسلسلي (يبقى في الفاتورة الأصلية)` : ''
          }. الفاتورة الأصلية لم تتغير.`
        );
      }
      closeEditor();
    } catch (err: unknown) {
      console.error('[InvoiceEditorView] Save error:', err);
      const msg = err instanceof Error ? err.message : 'حدث خطأ غير متوقع أثناء الاتصال بالخادم الرئيسي.';
      setSaveError(msg);
      toast.error(
        `⚠️ تنبيه أمان الفواتير:\n${msg}\n\nلم يتم إغلاق الفاتورة وبياناتك محفوظة في هذه النافذة دون أي فقدان. يرجى التحقق من الاتصال بالشبكة وإعادة المحاولة.`,
        7000
      );
    } finally {
      setIsSaving(false);
    }
  };

  return {
    isSaving,
    saveError,
    saveChanges,
  };
}
