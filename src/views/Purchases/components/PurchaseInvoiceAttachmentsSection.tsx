import React from 'react';
import { Paperclip, Plus, Minimize2, Maximize2, FileText, X, Loader2 } from 'lucide-react';
import { isImageAttachment, resolveAttachmentSource } from '../../../api/storageApi';
import type { AttachmentFile } from '../types';

export interface PurchaseInvoiceAttachmentsSectionProps {
  attachments: AttachmentFile[];
  isSideViewerOpen: boolean;
  setIsSideViewerOpen: (val: boolean) => void;
  activeSideAttachmentIdx: number;
  setActiveSideAttachmentIdx: (idx: number) => void;
  setSideViewerZoom: (zoom: number) => void;
  setSideViewerRotation: (rot: number) => void;
  onFileUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onRemoveAttachment: (idx: number) => void;
  isUploadingAttachments?: boolean;
}

export const PurchaseInvoiceAttachmentsSection: React.FC<PurchaseInvoiceAttachmentsSectionProps> = ({
  attachments,
  isSideViewerOpen,
  setIsSideViewerOpen,
  activeSideAttachmentIdx,
  setActiveSideAttachmentIdx,
  setSideViewerZoom,
  setSideViewerRotation,
  onFileUpload,
  onRemoveAttachment,
  isUploadingAttachments = false,
}) => {
  return (
    <div className="border border-slate-200 rounded-xl p-3 sm:p-4 bg-slate-50/60">
      <div className="flex justify-between items-center mb-3 flex-wrap gap-2">
        <div>
          <h4 className="font-bold text-sm text-slate-800 flex items-center gap-1.5">
            <Paperclip className="w-4 h-4 text-indigo-600" />
            صورة الفاتورة والمرفقات
          </h4>
          <p className="text-[11px] text-slate-500">
            إذا قمت بإرفاق صورة الفاتورة، يمكنك حفظها فوراً كمسودة دون إدراج البنود الآن.
          </p>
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
              className={`px-3 py-2 rounded-xl text-xs font-bold transition-all shadow-sm inline-flex items-center gap-1.5 ${
                isSideViewerOpen
                  ? 'bg-amber-100 text-amber-800 border border-amber-300 hover:bg-amber-200'
                  : 'bg-indigo-50 text-indigo-700 border border-indigo-200 hover:bg-indigo-100'
              }`}
              title={isSideViewerOpen ? 'إغلاق العرض الجانبي' : 'تكبير المرفقات وعرضها في جانب الحقول'}
            >
              {isSideViewerOpen ? (
                <>
                  <Minimize2 className="w-4 h-4" />
                  <span>تصغير المرفقات</span>
                </>
              ) : (
                <>
                  <Maximize2 className="w-4 h-4" />
                  <span>تكبير المرفقات</span>
                </>
              )}
            </button>
          )}

          <label className={`bg-indigo-600 hover:bg-indigo-700 text-white px-3.5 py-2 rounded-xl text-xs font-bold transition-colors shadow-sm inline-flex items-center gap-1.5 flex-shrink-0 ${isUploadingAttachments ? 'opacity-60 cursor-wait pointer-events-none' : 'cursor-pointer'}`}>
            {isUploadingAttachments ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
            {isUploadingAttachments ? 'جاري رفع المرفقات...' : 'إرفاق صورة الفاتورة'}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,application/pdf"
              multiple
              disabled={isUploadingAttachments}
              className="hidden"
              onChange={onFileUpload}
            />
          </label>
        </div>
      </div>

      {attachments.length > 0 ? (
        <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 gap-3">
          {attachments.map((att, attIdx) => (
            <div
              key={attIdx}
              onClick={() => {
                setActiveSideAttachmentIdx(attIdx);
                setIsSideViewerOpen(true);
                setSideViewerZoom(1);
                setSideViewerRotation(0);
              }}
              className={`relative group rounded-xl border overflow-hidden bg-white shadow-sm aspect-square flex flex-col items-center justify-center p-1 cursor-pointer transition-all ${
                isSideViewerOpen && activeSideAttachmentIdx === attIdx
                  ? 'border-indigo-500 ring-2 ring-indigo-200'
                  : 'border-slate-200 hover:border-indigo-300'
              }`}
              title="انقر لتكبير وعرض المرفق في الجانب"
            >
              {isImageAttachment(att) ? (
                <img src={resolveAttachmentSource(att)} crossOrigin="anonymous" alt={att.name} className="w-full h-full object-cover rounded-lg" />
              ) : (
                <div className="flex flex-col items-center justify-center text-slate-500">
                  <FileText className="w-8 h-8 text-indigo-500 mb-1" />
                  <span className="text-[10px] truncate max-w-[80px]">{att.name}</span>
                </div>
              )}
              <button
                type="button"
                disabled={isUploadingAttachments}
                onClick={(e) => {
                  e.stopPropagation();
                  onRemoveAttachment(attIdx);
                }}
                className="absolute top-1 left-1 bg-red-600 text-white p-1 rounded-full shadow hover:bg-red-700 disabled:opacity-40 transition-colors z-10"
                title="حذف المرفق"
              >
                <X className="w-3.5 h-3.5" />
              </button>
              <div className="absolute inset-0 bg-indigo-900/10 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center pointer-events-none">
                <Maximize2 className="w-5 h-5 text-indigo-600 drop-shadow" />
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="text-center py-3 text-xs text-slate-400 border border-dashed border-slate-300 rounded-xl bg-white/70">
          لا توجد صورة فاتورة مرفقة حالياً.
        </div>
      )}
    </div>
  );
};
