import { useState, useMemo, useRef, useCallback } from 'react';
import type { CollectionSetter } from '../../../hooks/useDatabaseCollection';
import { useConfirm } from '../../../context/ConfirmContext';
import { lookalikeParties, lookalikeQuestion, partyLinkNotice } from '../../../config/partyLinks';
import { useToast } from '../../../context/ToastContext';
import { findDuplicateParty } from '../../../config/partyNames';
import type { PurchaseExtraCost, PurchaseInvoice, PurchaseItem, Supplier, MasterMaterial } from '../../../types';
import type { AttachmentFile } from '../types';
import {
  applyPurchaseItemFieldChange,
  buildPurchaseInvoicePayload,
  createEmptyPurchaseItem,
  processAndUploadPurchaseAttachments,
  savePurchaseInvoiceWithReservation,
} from './purchaseEditorHelpers';
import {
  autoLinkMaterial,
  lastPurchases,
  linkPurchaseLine,
  materialNamed,
  priceInUnit,
  purchasableMaterials,
  unlinkPurchaseLine,
} from '../../../config/materialDetails';
import { materialByCode } from '../../../config/barcode';
import { normalizeMaterialId } from '../../../config/compositeMaterials';
import { normalizeUnitPair } from '../../../config/units';
import { localDateISO } from '../../../utils/localDate';

export interface UsePurchaseEditorProps {
  purchaseInvoices: PurchaseInvoice[];
  setPurchaseInvoices: CollectionSetter<PurchaseInvoice>;
  suppliers: Supplier[];
  setSuppliers: CollectionSetter<Supplier>;
  masterMaterials: MasterMaterial[];
  setMasterMaterials: CollectionSetter<MasterMaterial>;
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
  setMasterMaterials,
  currentUser,
  generateIdAsync,
  hasCreatePermission,
  hasEditPermission,
  idCountersRef,
}: UsePurchaseEditorProps) {
  const toast = useToast();
  const confirm = useConfirm();
  const [isEditorOpen, setIsEditorOpen] = useState(false);
  const [editingInvoiceId, setEditingInvoiceId] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);
  const reservedInvoiceRef = useRef<string | null>(null);

  const [invoiceDate, setInvoiceDate] = useState(() => localDateISO());
  const [selectedSupplierId, setSelectedSupplierId] = useState('');
  const [supplierName, setSupplierName] = useState('');
  const [supplierInvoiceNumber, setSupplierInvoiceNumber] = useState('');
  const [items, setItems] = useState<PurchaseItem[]>([]);
  const [discount, setDiscount] = useState<number | string>(0);
  const [notes, setNotes] = useState('');
  const [extraCosts, setExtraCosts] = useState<PurchaseExtraCost[]>([]);
  /** Null: the main warehouse. */
  const [warehouseId, setWarehouseId] = useState<string | null>(null);
  const [attachments, setAttachments] = useState<AttachmentFile[]>([]);
  const [isProcessingAttachments, setIsProcessingAttachments] = useState(false);
  const [manualDraft, setManualDraft] = useState(false);

  const [isSideViewerOpen, setIsSideViewerOpen] = useState(false);
  const [activeSideAttachmentIdx, setActiveSideAttachmentIdx] = useState(0);
  const [sideViewerZoom, setSideViewerZoom] = useState(1);
  const [sideViewerRotation, setSideViewerRotation] = useState(0);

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
  const bought = useMemo(() => lastPurchases(purchaseInvoices, masterMaterials), [purchaseInvoices, masterMaterials]);
  const netTotal = Math.max(0, subtotal - discountVal);

  const isDraftForm = useMemo(() => {
    if (manualDraft) return true;
    if (attachments.length > 0 && validItems.length === 0) return true;
    return false;
  }, [manualDraft, attachments.length, validItems.length]);

  const handleCloseEditor = useCallback(() => {
    if (isSaving || isProcessingAttachments) return;
    reservedInvoiceRef.current = null;
    setIsEditorOpen(false);
  }, [isSaving, isProcessingAttachments]);

  const handleOpenNewInvoice = () => {
    if (!hasCreatePermission) {
      toast.error('ليس لديك صلاحية لإنشاء فاتورة مشتريات');
      return;
    }
    reservedInvoiceRef.current = null;
    setEditingInvoiceId(null);
    setInvoiceDate(localDateISO());
    setSelectedSupplierId('');
    setSupplierName('');
    setSupplierInvoiceNumber('');
    setItems([createEmptyPurchaseItem()]);
    setDiscount(0);
    setNotes('');
    setExtraCosts([]);
    setWarehouseId(null);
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
    if (!hasEditPermission) {
      toast.error('ليس لديك صلاحية لتعديل فاتورة المشتريات');
      return;
    }
    reservedInvoiceRef.current = null;
    setEditingInvoiceId(inv.id);
    setInvoiceDate(inv.date ? inv.date.split('T')[0] : localDateISO());
    setSelectedSupplierId(inv.supplierId || (inv.supplierName ? '__manual__' : ''));
    setSupplierName(inv.supplierName || '');
    setSupplierInvoiceNumber(inv.invoiceNumber || '');
    setItems(
      inv.items && inv.items.length > 0
        ? JSON.parse(JSON.stringify(inv.items))
        : [createEmptyPurchaseItem()]
    );
    setDiscount(inv.discount || 0);
    setNotes(inv.notes || '');
    setExtraCosts(inv.extraCosts ?? []);
    setWarehouseId(inv.warehouseId ?? null);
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
    setItems((prev) => [...prev, createEmptyPurchaseItem(`-${Math.random()}`)]);
  };

  const handleRemoveItem = (idx: number) => {
    setItems((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleItemChange = (idx: number, field: keyof PurchaseItem, value: string | number) => {
    setItems((prev) => applyPurchaseItemFieldChange(prev, idx, field, value));
  };

  /** A scanned material: one more of it, or a new line in place of the empty one. False when nothing has this code. */
  const handleScan = (code: string): boolean => {
    const material = materialByCode(code, purchasableMaterials(masterMaterials));
    if (!material) return false;
    const id = normalizeMaterialId(material.id);
    setItems((prev) => {
      const same = prev.findIndex((it) => normalizeMaterialId(it.materialId) === id);
      if (same >= 0) return applyPurchaseItemFieldChange(prev, same, 'qty', (Number(prev[same].qty) || 0) + 1);
      const line = linkPurchaseLine(createEmptyPurchaseItem(`-${Math.random()}`), material, bought.get(id)?.price);
      return [...prev.filter((it) => it.itemName.trim()), line];
    });
    return true;
  };

  const updateItem = (idx: number, change: (item: PurchaseItem) => PurchaseItem) =>
    setItems((prev) => prev.map((item, i) => (i === idx ? change(item) : item)));

  const handleLinkItem = (idx: number, material: MasterMaterial) =>
    updateItem(idx, (item) => linkPurchaseLine(item, material, bought.get(normalizeMaterialId(material.id))?.price));

  const handleUnlinkItem = (idx: number) => updateItem(idx, unlinkPurchaseLine);

  /** A linked line written in another unit of its material; a price that was only suggested follows it. */
  const handleItemUnit = (idx: number, unit: string, material: MasterMaterial) =>
    updateItem(idx, (item) => {
      const base = [bought.get(normalizeMaterialId(material.id))?.price, material.defaultPrice];
      const unitPrice = priceInUnit(item.unitPrice, item.unit, unit, material, base);
      return { ...item, unit, unitPrice, totalPrice: (Number(item.qty) || 0) * unitPrice };
    });

  /** An expense line (transport on the supplier's invoice) that is part of what the materials cost. */
  const handleToggleCost = (idx: number, toCost: boolean) => updateItem(idx, (item) => ({ ...item, toCost: toCost || undefined }));

  /** Leaving the name of a line: one written exactly as a registered material is linked to it. */
  const handleItemNameDone = (idx: number) => {
    const material = items[idx] && autoLinkMaterial(items[idx], masterMaterials);
    if (material) handleLinkItem(idx, material);
  };

  /** Registers what a line buys as a new material (its price is what was paid) and links the line to it. */
  const handleCreateMaterial = async (idx: number): Promise<boolean> => {
    const item = items[idx];
    const name = item?.itemName.trim();
    if (!name) return false;
    const existing = materialNamed(name, masterMaterials);
    if (existing) {
      handleLinkItem(idx, existing);
      return true;
    }
    const material: MasterMaterial = {
      id: Date.now(),
      name,
      defaultPrice: Number(item.unitPrice) || 0,
      ...normalizeUnitPair(item.unit || 'قطعة', null),
      worksOfIds: [],
    };
    const res = await setMasterMaterials((prev) => [...prev, material], { optimistic: false });
    if (!res.success) {
      toast.error(res.error || 'تعذّرت إضافة المادة');
      return false;
    }
    handleLinkItem(idx, material);
    toast.success(`أُضيفت المادة «${name}» وارتبط بها البند`);
    return true;
  };

  const handleSupplierSelect = (id: string) => {
    setSelectedSupplierId(id);
    if (id === '__manual__') {
      setSupplierName('');
      return;
    }
    const found = suppliers.find((s) => s.id === id);
    setSupplierName(found ? found.name : '');
  };

  const handleQuickAddSupplier = () => {
    if (!quickSupplierName.trim()) {
      toast.warning('الرجاء كتابة اسم المورد');
      return;
    }
    // Same business under a slightly different name ("شركة السلام" / "السلام"): reuse the existing supplier.
    const existing = findDuplicateParty(quickSupplierName, suppliers);
    if (existing) {
      setSelectedSupplierId(existing.id);
      setSupplierName(existing.name);
      setQuickSupplierName('');
      setQuickSupplierPhone('');
      setShowQuickAddSupplier(false);
      toast.info(`المورد «${existing.name}» مسجل مسبقاً، تم اختياره بدلاً من إنشاء مورد مكرر.`);
      return;
    }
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
    setIsProcessingAttachments(true);
    setSaveError(null);
    try {
      const { uploaded, errors } = await processAndUploadPurchaseAttachments(files);
      if (uploaded.length > 0) setAttachments((prev) => [...prev, ...uploaded]);
      if (errors.length > 0) {
        const msg = `تعذر رفع بعض المرفقات:\n${errors.join('\n')}`;
        setSaveError(msg);
        toast.error(msg);
      }
    } finally {
      setIsProcessingAttachments(false);
      e.target.value = '';
    }
  };

  const handleRemoveAttachment = (idx: number) => {
    if (isProcessingAttachments || isSaving) return;
    setAttachments((prev) => {
      const next = prev.filter((_, i) => i !== idx);
      if (next.length === 0) setIsSideViewerOpen(false);
      return next;
    });
    setActiveSideAttachmentIdx((prev) => Math.max(0, Math.min(prev, attachments.length - 2)));
  };

  const handleSaveInvoice = async () => {
    if (isSaving || isProcessingAttachments) return;
    if (!supplierName.trim()) {
      toast.warning('الرجاء اختيار أو إدخال اسم المورد');
      return;
    }

    const hasAttachments = attachments.length > 0;
    const hasItems = validItems.length > 0;
    if (!hasAttachments && !hasItems) {
      toast.warning('يجب إما إدراج بنود الفاتورة أو إرفاق صورة الفاتورة الورقية لحفظها كمسودة تحتاج الإكمال.');
      return;
    }

    // A finished purchase in a name nobody registered registers that supplier; ask when it may be a misspelling.
    const savedAs = purchaseInvoices.find((inv) => inv.id === editingInvoiceId)?.supplierName?.trim();
    if (selectedSupplierId === '__manual__' && hasItems && !isDraftForm && savedAs !== supplierName.trim()) {
      const lookalikes = lookalikeParties(supplierName, suppliers);
      if (lookalikes.length > 0 && !(await confirm(lookalikeQuestion('supplier', supplierName, lookalikes)))) return;
    }

    setIsSaving(true);
    setSaveError(null);

    try {
      const determinedStatus: 'completed' | 'draft' = isDraftForm || !hasItems ? 'draft' : 'completed';
      const creatorName = currentUser?.displayName || currentUser?.username || 'المستخدم';
      const creatorId = currentUser?.id || 'admin';
      const existingInvoice = editingInvoiceId
        ? purchaseInvoices.find((inv) => inv.id === editingInvoiceId) || null
        : null;
      const invoiceYear = invoiceDate ? new Date(invoiceDate).getFullYear() : new Date().getFullYear();

      const { invoiceData, result } = await savePurchaseInvoiceWithReservation({
        editingInvoiceId,
        reservedInvoiceRef,
        supplierName,
        invoiceYear,
        generateIdAsync,
        setPurchaseInvoices,
        buildInvoiceData: (finalInvoiceId) =>
          buildPurchaseInvoicePayload({
            finalInvoiceId,
            invoiceDate,
            supplierName,
            selectedSupplierId,
            supplierInvoiceNumber,
            suppliers,
            validItems,
            subtotal,
            discountVal,
            netTotal,
            notes,
            extraCosts,
            warehouseId,
            attachments,
            determinedStatus,
            existingInvoice,
            creatorName,
            creatorId,
          }),
      });

      if (!result.success) {
        throw new Error(result.error || 'فشل حفظ فاتورة المشتريات على الخادم الرئيسي.');
      }

      const typedByHand = selectedSupplierId === '__manual__' ? { ...invoiceData, supplierId: undefined } : invoiceData;
      const notice = determinedStatus === 'completed' ? partyLinkNotice('supplier', typedByHand, result) : null;
      if (notice) toast.success(notice);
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
    handleCloseEditor,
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
    extraCosts,
    setExtraCosts,
    warehouseId,
    setWarehouseId,
    handleScan,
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
    isProcessingAttachments,
    isUploadingAttachments: isProcessingAttachments,
    saveError,
    handleOpenNewInvoice,
    handleEditInvoice,
    handleAddItem,
    handleRemoveItem,
    handleItemChange,
    handleItemNameDone,
    handleLinkItem,
    handleUnlinkItem,
    handleItemUnit,
    handleToggleCost,
    handleCreateMaterial,
    lastPurchases: bought,
    handleSupplierSelect,
    handleQuickAddSupplier,
    handleFileUpload,
    handleRemoveAttachment,
    handleSaveInvoice,
    idCountersRef,
  };
}
