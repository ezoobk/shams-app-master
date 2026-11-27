import { useState, useMemo } from 'react';
import { bulkUpsert } from '../../../api/client';
import { uploadStorageFiles } from '../../../api/storageApi';
import { useToast } from '../../../context/ToastContext';
import type { PurchaseInvoice, PurchaseItem, Supplier, MasterMaterial } from '../../../types';
import type { AttachmentFile } from '../types';

export interface UsePurchaseEditorProps {
  purchaseInvoices: PurchaseInvoice[];
  setPurchaseInvoices: React.Dispatch<React.SetStateAction<PurchaseInvoice[]>>;
  suppliers: Supplier[];
  setSuppliers: (suppliers: Supplier[]) => void;
  masterMaterials: MasterMaterial[];
  currentUser?: { id: string; displayName?: string; username: string } | null;
  generateIdAsync: (type: string, prefix?: string, suffix?: string, year?: number) => Promise<string>;
  hasCreatePermission: boolean;
  hasEditPermission: boolean;
  idCountersRef?: React.MutableRefObject<{ [key: string]: number }>;
}

export function usePurchaseEditor({
  purchaseInvoices,
  setPurchaseInvoices,
  suppliers,
  setSuppliers,
  masterMaterials,
  currentUser,
  generateIdAsync,
  hasCreatePermission,
  hasEditPermission,
  idCountersRef,
}: UsePurchaseEditorProps) {
  const toast = useToast();
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingInvoiceId, setEditingInvoiceId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [invoiceDate, setInvoiceDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [selectedSupplierId, setSelectedSupplierId] = useState('');
  const [supplierName, setSupplierName] = useState('');
  const [supplierInvoiceNumber, setSupplierInvoiceNumber] = useState('');
  const [items, setItems] = useState<PurchaseItem[]>([]);
  const [discount, setDiscount] = useState<number | string>(0);
  const [notes, setNotes] = useState('');
  const [attachments, setAttachments] = useState<AttachmentFile[]>([]);
  const [isUploadingAttachments, setIsUploadingAttachments] = useState(false);
  const [manualDraft, setManualDraft] = useState(false);

  // Side-by-side Attachment Viewer State
  const [isSideViewerOpen, setIsSideViewerOpen] = useState(false);
  const [activeSideAttachmentIdx, setActiveSideAttachmentIdx] = useState(0);
  const [sideViewerZoom, setSideViewerZoom] = useState(1);
  const [sideViewerRotation, setSideViewerRotation] = useState(0);

  // Quick Supplier Add
  const [showQuickAddSupplier, setShowQuickAddSupplier] = useState(false);
  const [quickSupplierName, setQuickSupplierName] = useState('');
  const [quickSupplierPhone, setQuickSupplierPhone] = useState('');

  const validItems = useMemo(
    () => items.filter((it) => it.itemName && it.itemName.trim() !== ''),
    [items]
  );
  const subtotal = useMemo(
    () => validItems.reduce((sum, item) => sum + (Number(item.totalPrice) || 0), 0),
    [validItems]
  );
  const discountVal = Number(discount) || 0;
  const netTotal = Math.max(0, subtotal - discountVal);

  const isDraftForm = useMemo(() => {
    if (manualDraft) return true;
    if (attachments.length > 0 && validItems.length === 0) return true;
    return false;
  }, [manualDraft, attachments.length, validItems.length]);

  const handleOpenNewInvoice = () => {
    if (!hasCreatePermission) { toast.error('ليس لديك صلاحية لإنشاء فاتورة مشتريات'); return; }
    setEditingInvoiceId(null);
    setInvoiceDate(new Date().toISOString().split('T')[0]);
    setSelectedSupplierId('');
    setSupplierName('');
    setSupplierInvoiceNumber('');
    setItems([
      { id: `item-${Date.now()}`, itemName: '', qty: 1, unit: 'قطعة', unitPrice: 0, totalPrice: 0, notes: '' },
    ]);
    setDiscount(0);
    setNotes('');
    setAttachments([]);
    setManualDraft(false);
    setIsSideViewerOpen(false);
    setActiveSideAttachmentIdx(0);
    setSideViewerZoom(1);
    setSideViewerRotation(0);
    setSaveError(null);
    setIsEditorOpen(true);
  };

  const handleEditInvoice = (inv: PurchaseInvoice) => {
    if (!hasEditPermission) { toast.error('ليس لديك صلاحية لتعديل فاتورة المشتريات'); return; }
    setEditingInvoiceId(inv.id);
    setInvoiceDate(inv.date ? inv.date.split('T')[0] : new Date().toISOString().split('T')[0]);
    setSelectedSupplierId(inv.supplierId || (inv.supplierName ? '__manual__' : ''));
    setSupplierName(inv.supplierName || '');
    setSupplierInvoiceNumber(inv.invoiceNumber || '');
    setItems(
      inv.items && inv.items.length > 0
        ? JSON.parse(JSON.stringify(inv.items))
        : [{ id: `item-${Date.now()}`, itemName: '', qty: 1, unit: 'قطعة', unitPrice: 0, totalPrice: 0, notes: '' }]
    );
    setDiscount(inv.discount || 0);
    setNotes(inv.notes || '');
    setAttachments(inv.attachments || []);
    setManualDraft(inv.status === 'draft');
    setIsSideViewerOpen(false);
    setActiveSideAttachmentIdx(0);
    setSideViewerZoom(1);
    setSideViewerRotation(0);
    setSaveError(null);
    setIsEditorOpen(true);
  };

  const handleAddItem = () => {
    setItems((prev) => [
      ...prev,
      {
        id: `item-${Date.now() + Math.random()}`,
        itemName: '',
        qty: 1,
        unit: 'قطعة',
        unitPrice: 0,
        totalPrice: 0,
        notes: '',
      },
    ]);
  };

  const handleRemoveItem = (idx: number) => {
    setItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleItemChange = (idx: number, field: keyof PurchaseItem, value: string | number) => {
    setItems((prev) => {
      const updated = [...prev];
      const item = { ...updated[idx], [field]: value };

      if (field === 'itemName') {
        const trimmed = String(value || '').trim().toLowerCase();
        const matched = masterMaterials.find((m) => m.name.toLowerCase() === trimmed);
        if (matched) {
          if (!item.unit || item.unit === 'قطعة') {
            item.unit = matched.unit || 'قطعة';
          }
          if (!item.unitPrice || Number(item.unitPrice) === 0) {
            item.unitPrice = Number(matched.price) || 0;
            item.totalPrice = (Number(item.qty) || 1) * (Number(matched.price) || 0);
          }
        }
      }

      if (field === 'qty' || field === 'unitPrice') {
        const q = field === 'qty' ? Number(value) || 0 : Number(item.qty) || 0;
        const p = field === 'unitPrice' ? Number(value) || 0 : Number(item.unitPrice) || 0;
        item.totalPrice = q * p;
      }
      updated[idx] = item;
      return updated;
    });
  };

  const handleSupplierSelect = (id: string) => {
    setSelectedSupplierId(id);
    if (id === '__manual__') {
      setSupplierName('');
      return;
    }
    const found = suppliers.find((s) => s.id === id);
    if (found) {
      setSupplierName(found.name);
    } else {
      setSupplierName('');
    }
  };

  const handleQuickAddSupplier = () => {
    if (!quickSupplierName.trim()) { toast.warning('الرجاء كتابة اسم المورد'); return; }
    const newId = `S${Date.now()}`;
    const newSup: Supplier = {
      id: newId,
      name: quickSupplierName.trim(),
      phone: quickSupplierPhone.trim(),
      notes: '',
    };
    setSuppliers([newSup, ...suppliers]);
    setSelectedSupplierId(newId);
    setSupplierName(newSup.name);
    setQuickSupplierName('');
    setQuickSupplierPhone('');
    setShowQuickAddSupplier(false);
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    setIsUploadingAttachments(true);
    setSaveError(null);
    try {
      const { uploaded, errors } = await uploadStorageFiles(files, 'purchases');
      if (uploaded.length > 0) setAttachments((prev) => [...prev, ...uploaded]);
      if (errors.length > 0) {
        const msg = `تعذر رفع بعض المرفقات:\n${errors.join('\n')}`;
        setSaveError(msg);
        toast.error(msg);
      }
    } finally {
      setIsUploadingAttachments(false);
      e.target.value = '';
    }
  };

  const handleRemoveAttachment = (idx: number) => {
    setAttachments((prev) => {
      const next = prev.filter((_, i) => i !== idx);
      if (next.length === 0) {
        setIsSideViewerOpen(false);
      }
      return next;
    });
    setActiveSideAttachmentIdx((prev) => Math.max(0, Math.min(prev, attachments.length - 2)));
  };

  const handleSaveInvoice = async () => {
    if (!supplierName.trim()) { toast.warning('الرجاء اختيار أو إدخال اسم المورد'); return; }

    const hasAttachments = attachments.length > 0;
    const hasItems = validItems.length > 0;

    if (!hasAttachments && !hasItems) {
      toast.warning('يجب إما إدراج بنود الفاتورة أو إرفاق صورة الفاتورة الورقية لحفظها كمسودة تحتاج الإكمال.');
      return;
    }

    setIsSaving(true);
    setSaveError(null);

    try {
      const determinedStatus: 'completed' | 'draft' = isDraftForm || !hasItems ? 'draft' : 'completed';

      const creatorName = currentUser?.displayName || currentUser?.username || 'المستخدم';
      const creatorId = currentUser?.id || 'admin';

      const existing = editingInvoiceId ? purchaseInvoices.find((inv) => inv.id === editingInvoiceId) : null;
      const invoiceYear = invoiceDate ? new Date(invoiceDate).getFullYear() : new Date().getFullYear();

      let finalInvoiceId = editingInvoiceId;
      if (!finalInvoiceId) {
        finalInvoiceId = await generateIdAsync('pinv', supplierName.trim(), '', invoiceYear);
      }

      const matchedSupplier = suppliers.find(
        (s) => s.name.trim().toLowerCase() === supplierName.trim().toLowerCase()
      );
      const resolvedSupplierId =
        selectedSupplierId && selectedSupplierId !== '__manual__'
          ? selectedSupplierId
          : matchedSupplier?.id || undefined;

      const invoiceData: PurchaseInvoice = {
        id: finalInvoiceId,
        date: invoiceDate ? new Date(invoiceDate).toISOString() : new Date().toISOString(),
        supplierName: supplierName.trim(),
        supplierId: resolvedSupplierId,
        invoiceNumber: supplierInvoiceNumber.trim() || undefined,
        items: validItems.map((it) => ({
          ...it,
          qty: Number(it.qty) || 0,
          unitPrice: Number(it.unitPrice) || 0,
          totalPrice: Number(it.totalPrice) || Number(it.qty) * Number(it.unitPrice),
        })),
        total: subtotal,
        discount: discountVal,
        netTotal: netTotal,
        notes: notes.trim() || undefined,
        attachments: attachments.length > 0 ? attachments : undefined,
        status: determinedStatus,
        createdBy: existing?.createdBy || creatorName,
        createdById: existing?.createdById || creatorId,
      };

      const upsertRes = await bulkUpsert('purchase_invoices', [invoiceData]);
      if (!upsertRes.success) {
        throw new Error(upsertRes.error || 'فشل حفظ فاتورة المشتريات على الخادم الرئيسي.');
      }

      if (editingInvoiceId) {
        setPurchaseInvoices((prev) =>
          prev.map((inv) => (inv.id === editingInvoiceId ? invoiceData : inv))
        );
      } else {
        setPurchaseInvoices((prev) => [
          invoiceData,
          ...prev.filter((inv) => inv.id !== finalInvoiceId),
        ]);
      }

      setIsEditorOpen(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'حدث خطأ غير متوقع أثناء حفظ فاتورة المشتريات على الخادم.';
      console.error('[PurchasesView] Save error:', err);
      setSaveError(msg);
      toast.error(
        `⚠️ تنبيه أمان فواتير المشتريات:\n${msg}\n\nلم يتم إغلاق الفاتورة وبياناتك محفوظة. يرجى التحقق من الاتصال بالشبكة وإعادة المحاولة.`,
        6000
      );
    } finally {
      setIsSaving(false);
    }
  };

  return {
    isEditorOpen,
    setIsEditorOpen,
    editingInvoiceId,
    invoiceDate,
    setInvoiceDate,
    selectedSupplierId,
    supplierName,
    setSupplierName,
    supplierInvoiceNumber,
    setSupplierInvoiceNumber,
    items,
    discount,
    setDiscount,
    notes,
    setNotes,
    attachments,
    manualDraft,
    setManualDraft,
    isSideViewerOpen,
    setIsSideViewerOpen,
    activeSideAttachmentIdx,
    setActiveSideAttachmentIdx,
    sideViewerZoom,
    setSideViewerZoom,
    sideViewerRotation,
    setSideViewerRotation,
    showQuickAddSupplier,
    setShowQuickAddSupplier,
    quickSupplierName,
    setQuickSupplierName,
    quickSupplierPhone,
    setQuickSupplierPhone,
    validItems,
    subtotal,
    discountVal,
    netTotal,
    isDraftForm,
    isSaving,
    isUploadingAttachments,
    saveError,
    handleOpenNewInvoice,
    handleEditInvoice,
    handleAddItem,
    handleRemoveItem,
    handleItemChange,
    handleSupplierSelect,
    handleQuickAddSupplier,
    handleFileUpload,
    handleRemoveAttachment,
    handleSaveInvoice,
    idCountersRef,
  };
}
