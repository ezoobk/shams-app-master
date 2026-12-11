import React, { useEffect } from 'react';
import { X, ChevronRight, ChevronLeft, FileText, Download } from 'lucide-react';
import { isImageAttachment, resolveAttachmentSource, downloadStorageAsset } from '../../../api/storageApi';
import type { PurchaseInvoice } from '../../../types';

export interface PurchaseAttachmentsLightboxModalProps {
  invoice: PurchaseInvoice | null;
  activeIdx: number;
  setActiveIdx: React.Dispatch<React.SetStateAction<number>>;
  onClose: () => void;
}

export const PurchaseAttachmentsLightboxModal: React.FC<PurchaseAttachmentsLightboxModalProps> = ({
  invoice,
  activeIdx,
  setActiveIdx,
  onClose,
}) => {
  const attachments = invoice?.attachments || [];

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (!invoice || attachments.length === 0) return;
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowRight' && attachments.length > 1) {
        e.preventDefault();
        setActiveIdx((prev) => (prev < attachments.length - 1 ? prev + 1 : 0));
      } else if (e.key === 'ArrowLeft' && attachments.length > 1) {
        e.preventDefault();
        setActiveIdx((prev) => (prev > 0 ? prev - 1 : attachments.length - 1));
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [invoice, attachments.length, onClose, setActiveIdx]);

  if (!invoice || attachments.length === 0) return null;

  const currentAttachment = attachments[activeIdx] || attachments[0];

  return (
    <div
      className="fixed inset-0 bg-black/90 z-[130] flex flex-col items-center justify-center p-4 animate-in fade-in duration-200"
      onClick={onClose}
    >
      <div
        className="w-full max-w-4xl flex justify-between items-center text-white mb-4 z-10"
        onClick={(e) => e.stopPropagation()}
      >
        <div>
          <h3 className="font-bold text-base sm:text-lg">
            مرفق فاتورة: {invoice.supplierName} ({invoice.invoiceNumber || invoice.id})
          </h3>
          <div className="text-xs text-slate-400">
            صورة {activeIdx + 1} من {attachments.length} (اضغط Esc للإغلاق)
          </div>
        </div>
        <button
          onClick={onClose}
          className="p-2 bg-white/10 hover:bg-white/20 rounded-full text-white transition-colors"
          title="إغلاق (Esc)"
        >
          <X className="w-6 h-6" />
        </button>
      </div>

      <div
        className="relative max-w-4xl w-full h-[75vh] flex items-center justify-center"
        onClick={(e) => e.stopPropagation()}
      >
        {isImageAttachment(currentAttachment) ? (
          <img
            src={resolveAttachmentSource(currentAttachment)}
            crossOrigin="anonymous"
            alt="Attachment"
            className="max-h-full max-w-full object-contain rounded-lg shadow-2xl"
          />
        ) : (
          <div className="bg-white p-8 rounded-2xl flex flex-col items-center">
            <FileText className="w-16 h-16 text-indigo-600 mb-3" />
            <div className="font-bold text-slate-800 mb-4">{currentAttachment?.name}</div>
            <button
              type="button"
              onClick={() => void downloadStorageAsset(resolveAttachmentSource(currentAttachment), currentAttachment?.name || 'attachment')}
              className="bg-indigo-600 text-white px-5 py-2 rounded-xl font-bold flex items-center gap-2 hover:bg-indigo-700"
            >
              <Download className="w-4 h-4" />
              تحميل المستند
            </button>
          </div>
        )}

        {attachments.length > 1 && (
          <>
            <button
              onClick={() => setActiveIdx((prev) => (prev > 0 ? prev - 1 : attachments.length - 1))}
              className="absolute right-2 top-1/2 -translate-y-1/2 bg-black/60 hover:bg-black/80 text-white p-3 rounded-full transition-colors shadow-lg"
              title="السابق"
            >
              <ChevronRight className="w-6 h-6" />
            </button>
            <button
              onClick={() => setActiveIdx((prev) => (prev < attachments.length - 1 ? prev + 1 : 0))}
              className="absolute left-2 top-1/2 -translate-y-1/2 bg-black/60 hover:bg-black/80 text-white p-3 rounded-full transition-colors shadow-lg"
              title="التالي"
            >
              <ChevronLeft className="w-6 h-6" />
            </button>
          </>
        )}
      </div>
    </div>
  );
};
