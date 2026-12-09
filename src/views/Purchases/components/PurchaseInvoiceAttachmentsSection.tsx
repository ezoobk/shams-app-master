import React from 'react';
import { Paperclip, Plus, Minimize2, Maximize2, FileText, X, Loader2 } from 'lucide-react';
import { Button, IconButton } from '../../../components/ui/Button';
import { buttonClasses } from '../../../components/ui/uiClasses';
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
  const openInViewer = (idx: number) => {
    setActiveSideAttachmentIdx(idx);
    setIsSideViewerOpen(true);
    setSideViewerZoom(1);
    setSideViewerRotation(0);
  };

  return (
    <section className="rounded-control p-3 sm:p-4 bg-surface-muted space-y-3">
      <div className="flex justify-between items-start flex-wrap gap-2">
        <div>
          <h3 className="font-bold text-sm text-ink flex items-center gap-1.5">
            <Paperclip className="w-4 h-4 text-brand-ink" aria-hidden="true" />
            صورة الفاتورة والمرفقات
          </h3>
          <p className="text-xs text-ink-muted">
            إذا قمت بإرفاق صورة الفاتورة، يمكنك حفظها فوراً كمسودة دون إدراج البنود الآن.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
              title={isSideViewerOpen ? 'إغلاق العرض الجانبي' : 'تكبير المرفقات وعرضها في جانب الحقول'}
            >
              {isSideViewerOpen ? 'تصغير المرفقات' : 'تكبير المرفقات'}
            </Button>
          )}

          <label
            className={`${buttonClasses({ variant: 'soft', size: 'sm' })} focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-brand-primary ${
              isUploadingAttachments ? 'opacity-60 cursor-wait pointer-events-none' : 'cursor-pointer'
            }`}
          >
            {isUploadingAttachments ? (
              <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
            ) : (
              <Plus className="w-4 h-4" aria-hidden="true" />
            )}
            {isUploadingAttachments ? 'جاري رفع المرفقات...' : 'إرفاق صورة الفاتورة'}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp,application/pdf"
              multiple
              disabled={isUploadingAttachments}
              className="sr-only"
              onChange={onFileUpload}
            />
          </label>
        </div>
      </div>

      {attachments.length > 0 ? (
        <ul className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-6 gap-3">
          {attachments.map((att, attIdx) => {
            const isActive = isSideViewerOpen && activeSideAttachmentIdx === attIdx;
            return (
              <li key={attIdx} className="relative">
                <button
                  type="button"
                  onClick={() => openInViewer(attIdx)}
                  aria-label={`عرض ${att.name} بجانب الحقول`}
                  aria-current={isActive || undefined}
                  title="انقر لتكبير وعرض المرفق في الجانب"
                  className={`w-full aspect-square rounded-control border overflow-hidden bg-surface-card flex flex-col items-center justify-center p-1 transition-colors focus-visible:outline-2 focus-visible:outline-brand-primary ${
                    isActive
                      ? 'border-brand-primary ring-2 ring-brand-soft-strong'
                      : 'border-border-subtle hover:border-border-strong'
                  }`}
                >
                  {isImageAttachment(att) ? (
                    <img
                      src={resolveAttachmentSource(att)}
                      crossOrigin="anonymous"
                      alt=""
                      className="w-full h-full object-cover rounded"
                    />
                  ) : (
                    <span className="flex flex-col items-center justify-center text-ink-muted">
                      <FileText className="w-8 h-8 text-brand-ink mb-1" aria-hidden="true" />
                      <span className="text-xs truncate max-w-[80px]">{att.name}</span>
                    </span>
                  )}
                </button>
                <IconButton
                  icon={X}
                  label={`حذف المرفق ${att.name}`}
                  title="حذف المرفق"
                  size="sm"
                  variant="danger"
                  disabled={isUploadingAttachments}
                  onClick={() => onRemoveAttachment(attIdx)}
                  className="absolute top-1 left-1"
                />
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="text-center py-3 text-xs text-ink-muted border border-dashed border-border-strong rounded-control bg-surface-card">
          لا توجد صورة فاتورة مرفقة حالياً.
        </p>
      )}
    </section>
  );
};
