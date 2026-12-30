import React, { useEffect } from 'react';
import { ShoppingBag, Minimize2, Maximize2, X, AlertCircle, Save } from 'lucide-react';
import { Button, IconButton } from '../../../components/ui/Button';
import { Badge } from '../../../components/ui/Badge';
import { Field, Input, Textarea } from '../../../components/ui/Field';
import { formatCurrency } from '../../../utils/formatters';
import { PurchaseAttachmentViewer } from './PurchaseAttachmentViewer';
import { PurchaseInvoiceGeneralForm } from './PurchaseInvoiceGeneralForm';
import { PurchaseInvoiceAttachmentsSection } from './PurchaseInvoiceAttachmentsSection';
import { PurchaseInvoiceItemsTable } from './PurchaseInvoiceItemsTable';
import type { Supplier, MasterMaterial } from '../../../types';
import { PurchaseExtraCosts } from './PurchaseExtraCosts';
import { isLinkedLine } from '../../../config/materialDetails';
import { useInventory } from '../../../context/InventoryContext';
import { WarehouseField } from '../../Inventory/WarehouseField';
import type { usePurchaseEditor } from '../hooks/usePurchaseEditor';

export interface PurchaseInvoiceEditorModalProps {
  editor: ReturnType<typeof usePurchaseEditor>;
  suppliers: Supplier[];
  masterMaterials: MasterMaterial[];
  canCreateMaterials: boolean;
  currentUser?: { id: string; displayName?: string; username: string } | null;
}

export const PurchaseInvoiceEditorModal: React.FC<PurchaseInvoiceEditorModalProps> = ({
  editor,
  suppliers,
  masterMaterials,
  canCreateMaterials,
  currentUser,
}) => {
  const {
    isEditorOpen,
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
    netTotal,
    isDraftForm,
    isSaving,
    isProcessingAttachments,
    saveError,
    handleAddItem,
    handleRemoveItem,
    handleItemChange,
    handleSupplierSelect,
    handleQuickAddSupplier,
    handleFileUpload,
    handleRemoveAttachment,
    handleSaveInvoice,
    idCountersRef,
  } = editor;

  const { enabled: stockOn } = useInventory();
  const isBusy = isSaving || isProcessingAttachments;

  useEffect(() => {
    if (!isEditorOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      // A dialog opened on top of the editor handles its own Escape.
      if (document.querySelector('[aria-modal="true"]:not([data-purchase-editor])')) return;
      e.preventDefault();
      if (!isBusy) {
        handleCloseEditor();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isEditorOpen, isBusy, handleCloseEditor]);

  if (!isEditorOpen) return null;

  const isSplit = isSideViewerOpen && attachments.length > 0;
  const referencePreview = editingInvoiceId
    ? editingInvoiceId
    : `Ref-${(idCountersRef?.current?.pinv || 1).toString().padStart(3, '0')}-PINV-${
        invoiceDate ? new Date(invoiceDate).getFullYear() : new Date().getFullYear()
      }-${supplierName.trim() || 'اسم_المورد'}`;

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-end sm:items-center justify-center sm:p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="purchase-editor-title"
        data-purchase-editor
        className={`bg-surface-card border border-border-subtle shadow-overlay rounded-t-2xl sm:rounded-2xl w-full flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-150 transition-[max-width] ${
          isSplit ? 'max-w-[98vw] 2xl:max-w-[1750px] h-[92dvh]' : 'max-w-4xl max-h-[92dvh]'
        }`}
      >
        <div className="px-4 sm:px-5 pt-4 pb-3 border-b border-border-subtle flex justify-between items-start gap-3 shrink-0">
          <div className="min-w-0">
            <h2 id="purchase-editor-title" className="font-bold text-ink text-lg flex items-center gap-2">
              <ShoppingBag className="w-5 h-5 text-brand-ink shrink-0" aria-hidden="true" />
              {editingInvoiceId ? 'تعديل فاتورة مشتريات' : 'فاتورة مشتريات جديدة'}
            </h2>
            <div className="text-xs text-ink-muted flex items-center gap-2 flex-wrap mt-1">
              <span>
                بواسطة:{' '}
                <span className="font-bold text-ink">
                  {currentUser?.displayName || currentUser?.username || 'المستخدم'}
                </span>
              </span>
              <span aria-hidden="true">•</span>
              <Badge tone="neutral" className="font-mono">
                {!editingInvoiceId && <span className="font-sans">الترميز:</span>}
                <bdi>{referencePreview}</bdi>
              </Badge>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {attachments.length > 0 && (
              <Button
                variant="secondary"
                size="sm"
                icon={isSideViewerOpen ? Minimize2 : Maximize2}
                aria-pressed={isSideViewerOpen}
                onClick={() => {
                  setIsSideViewerOpen(!isSideViewerOpen);
                  setSideViewerZoom(1);
                  setSideViewerRotation(0);
                }}
                title={isSideViewerOpen ? 'إغلاق العرض الجانبي للمرفقات' : 'تكبير المرفقات وعرضها بجانب الحقول'}
              >
                <span className={isSideViewerOpen ? 'hidden sm:inline' : ''}>
                  {isSideViewerOpen ? 'إغلاق العرض الجانبي' : 'تكبير المرفقات'}
                </span>
              </Button>
            )}
            <IconButton icon={X} label="إغلاق" size="sm" disabled={isBusy} onClick={handleCloseEditor} />
          </div>
        </div>

        <div className={`flex-1 min-h-0 ${isSplit ? 'flex flex-col lg:flex-row overflow-hidden' : 'overflow-y-auto'}`}>
          <div
            className={`p-4 sm:p-5 space-y-5 overflow-y-auto ${
              isSplit ? 'w-full lg:w-7/12 xl:w-1/2 lg:border-e border-border-subtle' : 'w-full'
            }`}
          >
            {isDraftForm && (
              <div
                role="status"
                className="bg-warning-soft text-warning-ink rounded-control p-3 flex items-start gap-2.5 text-xs"
              >
                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                <div>
                  <p className="font-bold mb-0.5">سيتم حفظ الفاتورة كـ &quot;مسودة تحتاج إكمال&quot;:</p>
                  <p>
                    {attachments.length > 0 && validItems.length === 0
                      ? 'تم إرفاق صورة الفاتورة بدون إدراج بنود تفصيلية، وسيتمكن فريق العمل من إكمال بنودها لاحقاً.'
                      : 'تم تفعيل وضع المسودة يدوياً لحفظ الفاتورة والرجوع لإكمالها لاحقاً.'}
                  </p>
                </div>
              </div>
            )}

            <PurchaseInvoiceGeneralForm
              invoiceDate={invoiceDate}
              setInvoiceDate={setInvoiceDate}
              selectedSupplierId={selectedSupplierId}
              onSupplierSelect={handleSupplierSelect}
              supplierName={supplierName}
              setSupplierName={setSupplierName}
              supplierInvoiceNumber={supplierInvoiceNumber}
              setSupplierInvoiceNumber={setSupplierInvoiceNumber}
              suppliers={suppliers}
              showQuickAddSupplier={showQuickAddSupplier}
              setShowQuickAddSupplier={setShowQuickAddSupplier}
              quickSupplierName={quickSupplierName}
              setQuickSupplierName={setQuickSupplierName}
              quickSupplierPhone={quickSupplierPhone}
              setQuickSupplierPhone={setQuickSupplierPhone}
              onQuickAddSupplier={handleQuickAddSupplier}
            />

            <PurchaseInvoiceAttachmentsSection
              attachments={attachments}
              isSideViewerOpen={isSideViewerOpen}
              setIsSideViewerOpen={setIsSideViewerOpen}
              activeSideAttachmentIdx={activeSideAttachmentIdx}
              setActiveSideAttachmentIdx={setActiveSideAttachmentIdx}
              setSideViewerZoom={setSideViewerZoom}
              setSideViewerRotation={setSideViewerRotation}
              onFileUpload={handleFileUpload}
              onRemoveAttachment={handleRemoveAttachment}
              isUploadingAttachments={isProcessingAttachments}
            />

            <PurchaseInvoiceItemsTable
              items={items}
              masterMaterials={masterMaterials}
              hasAttachments={attachments.length > 0}
              onAddItem={handleAddItem}
              onRemoveItem={handleRemoveItem}
              onItemChange={handleItemChange}
              onItemNameDone={editor.handleItemNameDone}
              onLinkItem={editor.handleLinkItem}
              onUnlinkItem={editor.handleUnlinkItem}
              onItemUnit={editor.handleItemUnit}
              onToggleCost={stockOn ? editor.handleToggleCost : undefined}
              onCreateMaterial={editor.handleCreateMaterial}
              onScan={editor.handleScan}
              lastPurchases={editor.lastPurchases}
              canCreateMaterials={canCreateMaterials}
            />

            {stockOn && items.some(isLinkedLine) && (
              <WarehouseField label="تدخل المواد إلى المخزن" value={editor.warehouseId} onChange={editor.setWarehouseId} className="sm:w-72" />
            )}

            {((stockOn && items.some(isLinkedLine)) || editor.extraCosts.length > 0) && (
              <PurchaseExtraCosts costs={editor.extraCosts} onChange={editor.setExtraCosts} />
            )}

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Field label="ملاحظات الفاتورة">
                  {({ id }) => (
                    <Textarea
                      id={id}
                      rows={3}
                      className="resize-none"
                      placeholder="طريقة الدفع، المستلم، أو أي تفاصيل أخرى..."
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                    />
                  )}
                </Field>
                <label className="flex items-center gap-2 cursor-pointer select-none text-sm text-ink">
                  <input
                    type="checkbox"
                    checked={manualDraft}
                    onChange={(e) => setManualDraft(e.target.checked)}
                    className="w-4 h-4 accent-brand-primary"
                  />
                  حفظ كمسودة تحتاج إكمال ومراجعة لاحقاً
                </label>
              </div>

              <dl className="bg-surface-muted p-4 rounded-control space-y-2 text-sm">
                <div className="flex justify-between items-center gap-3">
                  <dt className="text-ink-muted">المجموع الفرعي</dt>
                  <dd className="font-bold font-mono tabular-nums text-ink">{formatCurrency(subtotal)}</dd>
                </div>
                <div className="flex justify-between items-center gap-3">
                  <dt>
                    <label htmlFor="purchase-discount" className="text-ink-muted">
                      الخصم / التخفيض
                    </label>
                  </dt>
                  <dd>
                    <Input
                      id="purchase-discount"
                      type="number"
                      min="0"
                      step="any"
                      className="w-32 text-center font-mono"
                      value={discount}
                      onChange={(e) => setDiscount(e.target.value)}
                    />
                  </dd>
                </div>
                <div className="pt-2 border-t border-border-subtle flex justify-between items-center gap-3">
                  <dt className="font-bold text-ink">الصافي الإجمالي</dt>
                  <dd className="font-bold text-xl text-brand-ink font-mono tabular-nums">
                    {formatCurrency(netTotal)}
                  </dd>
                </div>
              </dl>
            </div>
          </div>

          {isSplit && (
            <PurchaseAttachmentViewer
              attachments={attachments}
              activeSideAttachmentIdx={activeSideAttachmentIdx}
              setActiveSideAttachmentIdx={setActiveSideAttachmentIdx}
              sideViewerZoom={sideViewerZoom}
              setSideViewerZoom={setSideViewerZoom}
              sideViewerRotation={sideViewerRotation}
              setSideViewerRotation={setSideViewerRotation}
              onClose={() => setIsSideViewerOpen(false)}
            />
          )}
        </div>

        {saveError && (
          <div
            role="alert"
            className="mx-4 mb-2 mt-2 bg-danger-soft text-danger-ink rounded-control p-3 flex flex-wrap items-center gap-3 text-sm"
          >
            <AlertCircle className="w-5 h-5 shrink-0" aria-hidden="true" />
            <p className="flex-1 font-bold">{saveError}</p>
            <Button variant="danger" size="sm" onClick={handleSaveInvoice}>
              إعادة المحاولة
            </Button>
          </div>
        )}

        <div className="px-4 sm:px-5 py-3 border-t border-border-subtle bg-surface-app flex flex-wrap gap-2 justify-end shrink-0 rounded-b-2xl">
          <Button variant="secondary" disabled={isBusy} onClick={handleCloseEditor}>
            إلغاء
          </Button>
          <Button icon={Save} loading={isBusy} onClick={handleSaveInvoice}>
            {isSaving
              ? 'جاري التحقق والحفظ بالخادم...'
              : isProcessingAttachments
                ? 'جاري معالجة ورفع المرفقات...'
                : isDraftForm
                  ? 'حفظ كمسودة'
                  : 'حفظ الفاتورة'}
          </Button>
        </div>
      </div>
    </div>
  );
};
