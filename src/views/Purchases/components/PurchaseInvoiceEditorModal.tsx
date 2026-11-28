import React, { useEffect } from 'react';
import { ShoppingBag, Minimize2, Maximize2, X, AlertCircle, Loader2, Save } from 'lucide-react';
import { formatCurrency } from '../../../utils/formatters';
import { PurchaseAttachmentViewer } from './PurchaseAttachmentViewer';
import { PurchaseInvoiceGeneralForm } from './PurchaseInvoiceGeneralForm';
import { PurchaseInvoiceAttachmentsSection } from './PurchaseInvoiceAttachmentsSection';
import { PurchaseInvoiceItemsTable } from './PurchaseInvoiceItemsTable';
import type { Supplier, MasterMaterial } from '../../../types';
import type { usePurchaseEditor } from '../hooks/usePurchaseEditor';

export interface PurchaseInvoiceEditorModalProps {
  editor: ReturnType<typeof usePurchaseEditor>;
  suppliers: Supplier[];
  masterMaterials: MasterMaterial[];
  currentUser?: { id: string; displayName?: string; username: string } | null;
}

export const PurchaseInvoiceEditorModal: React.FC<PurchaseInvoiceEditorModalProps> = ({
  editor,
  suppliers,
  masterMaterials,
  currentUser,
}) => {
  const {
    isEditorOpen, handleCloseEditor, editingInvoiceId, invoiceDate, setInvoiceDate,
    selectedSupplierId, supplierName, setSupplierName, supplierInvoiceNumber, setSupplierInvoiceNumber,
    items, discount, setDiscount, notes, setNotes, attachments, manualDraft, setManualDraft,
    isSideViewerOpen, setIsSideViewerOpen, activeSideAttachmentIdx, setActiveSideAttachmentIdx,
    sideViewerZoom, setSideViewerZoom, sideViewerRotation, setSideViewerRotation,
    showQuickAddSupplier, setShowQuickAddSupplier, quickSupplierName, setQuickSupplierName,
    quickSupplierPhone, setQuickSupplierPhone, validItems, subtotal, netTotal, isDraftForm,
    isSaving, isProcessingAttachments, saveError, handleAddItem, handleRemoveItem,
    handleItemChange, handleSupplierSelect, handleQuickAddSupplier, handleFileUpload,
    handleRemoveAttachment, handleSaveInvoice, idCountersRef,
  } = editor;

  const isBusy = isSaving || isProcessingAttachments;

  useEffect(() => {
    if (!isEditorOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      e.preventDefault();
      if (!isBusy) {
        handleCloseEditor();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isEditorOpen, isBusy, handleCloseEditor]);

  if (!isEditorOpen) return null;

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-1 sm:p-3 md:p-4 overflow-y-auto">
      <div
        className={`bg-white rounded-2xl shadow-2xl w-full flex flex-col overflow-hidden animate-in fade-in zoom-in-95 duration-200 my-auto transition-all ${
          isSideViewerOpen && attachments.length > 0
            ? 'max-w-[98vw] 2xl:max-w-[1750px] h-[95vh]'
            : 'max-w-4xl max-h-[95vh]'
        }`}
      >
        {/* Modal Header */}
        <div className="p-3.5 sm:p-5 border-b border-slate-200 flex justify-between items-center bg-slate-50 flex-shrink-0">
          <div className="flex items-center gap-2">
            <ShoppingBag className="w-6 h-6 text-indigo-600 flex-shrink-0" />
            <div>
              <h2 className="font-black text-slate-800 text-base sm:text-lg">
                {editingInvoiceId ? 'تعديل فاتورة مشتريات' : 'فاتورة مشتريات جديدة'}
              </h2>
              <div className="text-[11px] text-slate-500 flex items-center gap-2 flex-wrap mt-0.5">
                <span>
                  بواسطة:{' '}
                  <span className="font-bold text-indigo-600">
                    {currentUser?.displayName || currentUser?.username || 'المستخدم'}
                  </span>
                </span>
                <span className="text-slate-300">•</span>
                <span className="font-mono font-bold text-indigo-700 bg-indigo-50 px-2 py-0.5 rounded border border-indigo-200">
                  {editingInvoiceId
                    ? editingInvoiceId
                    : `الترميز: Ref-${(idCountersRef?.current?.pinv || 1).toString().padStart(3, '0')}-PINV-${
                        invoiceDate ? new Date(invoiceDate).getFullYear() : new Date().getFullYear()
                      }-${supplierName.trim() || 'اسم_المورد'}`}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            {attachments.length > 0 && (
              <button
                type="button"
                onClick={() => {
                  setIsSideViewerOpen(!isSideViewerOpen);
                  setSideViewerZoom(1);
                  setSideViewerRotation(0);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-all shadow-sm flex items-center gap-1.5 ${
                  isSideViewerOpen
                    ? 'bg-amber-100 text-amber-800 border border-amber-300 hover:bg-amber-200'
                    : 'bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100'
                }`}
                title={isSideViewerOpen ? 'إغلاق العرض الجانبي للمرفقات' : 'تكبير المرفقات وعرضها بجانب الحقول'}
              >
                {isSideViewerOpen ? (
                  <>
                    <Minimize2 className="w-3.5 h-3.5" />
                    <span className="hidden sm:inline">إغلاق العرض الجانبي</span>
                  </>
                ) : (
                  <>
                    <Maximize2 className="w-3.5 h-3.5" />
                    <span>تكبير المرفقات</span>
                  </>
                )}
              </button>
            )}

            <button
              type="button"
              disabled={isBusy}
              onClick={handleCloseEditor}
              className="p-1.5 hover:bg-slate-200 disabled:opacity-40 rounded-lg text-slate-500 hover:text-slate-800 transition-colors"
            >
              <X className="w-6 h-6" />
            </button>
          </div>
        </div>

        {/* Modal Body */}
        <div
          className={`flex-1 overflow-hidden min-h-0 ${
            isSideViewerOpen && attachments.length > 0 ? 'flex flex-col lg:flex-row' : 'overflow-y-auto'
          }`}
        >
          {/* Form Fields Column */}
          <div
            className={`p-3 sm:p-6 space-y-5 text-start overflow-y-auto ${
              isSideViewerOpen && attachments.length > 0
                ? 'w-full lg:w-7/12 xl:w-1/2 border-l border-slate-200'
                : 'w-full'
            }`}
          >
            {isDraftForm && (
              <div className="bg-amber-50 border border-amber-200 rounded-xl p-3 flex items-start gap-2.5 text-xs text-amber-800 animate-in fade-in duration-200">
                <AlertCircle className="w-4 h-4 text-amber-600 flex-shrink-0 mt-0.5" />
                <div>
                  <div className="font-bold text-amber-900 mb-0.5">سيتم حفظ الفاتورة كـ &quot;مسودة تحتاج إكمال&quot;:</div>
                  <div>
                    {attachments.length > 0 && validItems.length === 0
                      ? 'تم إرفاق صورة الفاتورة بدون إدراج بنود تفصيلية، وسيتمكن فريق العمل من إكمال بنودها لاحقاً.'
                      : 'تم تفعيل وضع المسودة يدوياً لحفظ الفاتورة والرجوع لإكمالها لاحقاً.'}
                  </div>
                </div>
              </div>
            )}

            {/* General Info Grid & Supplier Drawer */}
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

            {/* Attachments Section */}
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

            {/* Items Section */}
            <PurchaseInvoiceItemsTable
              items={items}
              masterMaterials={masterMaterials}
              hasAttachments={attachments.length > 0}
              onAddItem={handleAddItem}
              onRemoveItem={handleRemoveItem}
              onItemChange={handleItemChange}
            />

            {/* Financial Calculation & Notes */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">ملاحظات الفاتورة</label>
                <textarea
                  rows={3}
                  placeholder="طريقة الدفع، المستلم، أو أي تفاصيل أخرى..."
                  className="w-full p-2.5 border border-slate-300 rounded-xl outline-none focus:border-indigo-500 text-sm resize-none"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                />
                <label className="mt-2 flex items-center gap-2 cursor-pointer select-none text-xs font-bold text-slate-700">
                  <input
                    type="checkbox"
                    checked={manualDraft}
                    onChange={(e) => setManualDraft(e.target.checked)}
                    className="w-4 h-4 rounded text-indigo-600 focus:ring-indigo-500"
                  />
                  <span>حفظ كمسودة تحتاج إكمال ومراجعة لاحقاً</span>
                </label>
              </div>

              <div className="bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-2">
                <div className="flex justify-between items-center text-sm">
                  <span className="font-bold text-slate-600">المجموع الفرعي:</span>
                  <span className="font-bold font-mono dir-ltr">{formatCurrency(subtotal)}</span>
                </div>

                <div className="flex justify-between items-center text-sm">
                  <span className="font-bold text-slate-600">الخصم / التخفيض:</span>
                  <div className="flex items-center gap-1 w-32">
                    <input
                      type="number"
                      min="0"
                      step="any"
                      className="w-full p-1.5 border border-slate-300 rounded text-center font-mono font-bold text-sm bg-white"
                      value={discount}
                      onChange={(e) => setDiscount(e.target.value)}
                    />
                  </div>
                </div>

                <div className="pt-2 border-t border-slate-300 flex justify-between items-center">
                  <span className="font-black text-base text-slate-800">الصافي الإجمالي:</span>
                  <span className="font-black text-xl text-indigo-700 font-mono dir-ltr">
                    {formatCurrency(netTotal)}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Side-by-side Attachment Viewer Column */}
          {isSideViewerOpen && attachments.length > 0 && (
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

        {/* Save Error Alert Banner */}
        {saveError && (
          <div className="mx-4 mb-2 bg-red-50 border border-red-300 rounded-xl p-3 flex items-center gap-3 text-red-700 text-xs sm:text-sm animate-in fade-in">
            <AlertCircle className="w-5 h-5 flex-shrink-0 text-red-600" />
            <div className="flex-1 font-bold">{saveError}</div>
            <button
              type="button"
              onClick={handleSaveInvoice}
              className="px-3 py-1 bg-red-600 text-white rounded-lg text-xs font-bold hover:bg-red-700 transition-colors shadow-xs"
            >
              إعادة المحاولة
            </button>
          </div>
        )}

        {/* Modal Footer */}
        <div className="p-3 sm:p-4 border-t border-slate-200 bg-slate-50 flex gap-2 justify-end flex-shrink-0">
          <button
            type="button"
            disabled={isBusy}
            onClick={handleCloseEditor}
            className="px-5 py-2.5 rounded-xl font-bold text-slate-600 bg-white border border-slate-300 hover:bg-slate-100 disabled:opacity-50 transition-colors text-sm"
          >
            إلغاء
          </button>
          <button
            type="button"
            disabled={isBusy}
            onClick={handleSaveInvoice}
            className="px-7 py-2.5 rounded-xl font-bold text-white bg-indigo-600 hover:bg-indigo-700 disabled:bg-indigo-800 disabled:opacity-75 shadow-sm flex items-center gap-2 text-sm transition-colors"
          >
            {isBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
            {isSaving
              ? 'جاري التحقق والحفظ بالخادم...'
              : isProcessingAttachments
                ? 'جاري معالجة ورفع المرفقات...'
                : isDraftForm
                  ? 'حفظ كمسودة'
                  : 'حفظ الفاتورة'}
          </button>
        </div>
      </div>
    </div>
  );
};
