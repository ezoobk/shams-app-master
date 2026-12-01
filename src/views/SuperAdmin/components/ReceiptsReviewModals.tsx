import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import type { AdminReceiptView } from '../../../api/superAdminApi';
import { resolveStorageAssetUrl } from '../../../api/storageApi';

interface ReceiptsReviewModalsProps {
  approveTarget: AdminReceiptView | null;
  onCloseApprove: () => void;
  onConfirmApprove: () => void;
  rejectTarget: AdminReceiptView | null;
  rejectReason: string;
  onRejectReasonChange: (val: string) => void;
  onCloseReject: () => void;
  onConfirmReject: (e: React.FormEvent) => void;
  previewReceipt: AdminReceiptView | null;
  previewLoading: boolean;
  previewError: string | null;
  pdfBlobUrl: string | null;
  onClosePreview: () => void;
  busyId: string | null;
}

/** Approve confirmation, rejection reason, and attachment preview modals wrapped in max-h-[90dvh] with Escape close. */
export const ReceiptsReviewModals: React.FC<ReceiptsReviewModalsProps> = ({
  approveTarget,
  onCloseApprove,
  onConfirmApprove,
  rejectTarget,
  rejectReason,
  onRejectReasonChange,
  onCloseReject,
  onConfirmReject,
  previewReceipt,
  previewLoading,
  previewError,
  pdfBlobUrl,
  onClosePreview,
  busyId,
}) => {
  useEffect(() => {
    if (!approveTarget && !rejectTarget && !previewReceipt) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (previewReceipt) onClosePreview();
        else if (rejectTarget) onCloseReject();
        else if (approveTarget) onCloseApprove();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [approveTarget, rejectTarget, previewReceipt, onCloseApprove, onCloseReject, onClosePreview]);

  return (
    <>
      {approveTarget && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-3 sm:p-4">
          <div className="bg-white rounded-2xl max-w-md w-full max-h-[90dvh] overflow-y-auto p-5 sm:p-6 space-y-4 shadow-xl">
            <h3 className="text-lg font-black text-slate-800">تأكيد اعتماد إشعار الدفع</h3>
            <p className="text-sm text-slate-600">
              هل تريد اعتماد إيصال <strong>{approveTarget.tenantName || approveTarget.tenantSlug}</strong> بمبلغ{' '}
              <strong className="tabular-nums">{approveTarget.amount} {approveTarget.currency}</strong> لتفعيل باقة{' '}
              <strong className="uppercase">{approveTarget.planCode}</strong> وإصدار الفاتورة الرسمية؟
            </p>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={onCloseApprove}
                className="min-h-[38px] px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-sm font-bold cursor-pointer"
              >
                تراجع
              </button>
              <button
                type="button"
                disabled={busyId === approveTarget.id}
                onClick={onConfirmApprove}
                className="min-h-[38px] px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold cursor-pointer"
              >
                اعتماد الآن
              </button>
            </div>
          </div>
        </div>
      )}

      {rejectTarget && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-3 sm:p-4">
          <form
            onSubmit={onConfirmReject}
            className="bg-white rounded-2xl max-w-md w-full max-h-[90dvh] overflow-y-auto p-5 sm:p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-lg font-black text-red-700">رفض إشعار الدفع</h3>
            <textarea
              required
              minLength={3}
              rows={3}
              value={rejectReason}
              onChange={(e) => onRejectReasonChange(e.target.value)}
              placeholder="اكتب سبب الرفض ليظهر للشركة..."
              className="w-full border border-slate-300 rounded-xl p-3 text-sm focus:ring-2 focus:ring-red-500 outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={onCloseReject}
                className="min-h-[38px] px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-sm font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={busyId === rejectTarget.id}
                className="min-h-[38px] px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-bold cursor-pointer"
              >
                تأكيد الرفض
              </button>
            </div>
          </form>
        </div>
      )}

      {previewReceipt && (
        <div className="fixed inset-0 bg-black/75 z-50 flex items-center justify-center p-2.5 sm:p-4">
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[90dvh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-4 sm:px-5 py-3 border-b border-slate-200 flex items-center justify-between gap-2 shrink-0">
              <div className="font-black text-slate-800 text-sm truncate">
                معاينة إشعار: {previewReceipt.tenantName || previewReceipt.tenantSlug} — {previewReceipt.bankReference || ''}
              </div>
              <button
                type="button"
                onClick={onClosePreview}
                className="min-h-[36px] min-w-[36px] inline-flex items-center justify-center p-1.5 rounded-lg hover:bg-slate-100 text-slate-600 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 flex-1 overflow-y-auto bg-slate-100 flex items-center justify-center min-h-[280px] sm:min-h-[400px]">
              {previewLoading ? (
                <div className="text-sm font-bold text-slate-600">جارٍ تحميل المستند الآمن...</div>
              ) : previewError ? (
                <div className="text-sm font-bold text-red-600">{previewError}</div>
              ) : pdfBlobUrl ? (
                <iframe
                  src={pdfBlobUrl}
                  title="معاينة PDF الإيصال"
                  className="w-full h-[65dvh] rounded-lg bg-white border border-slate-200"
                />
              ) : previewReceipt.receiptUrl ? (
                <img
                  src={resolveStorageAssetUrl(previewReceipt.receiptUrl)}
                  alt="إشعار التحويل البنكي"
                  className="max-w-full max-h-[65dvh] object-contain rounded-lg shadow"
                />
              ) : null}
            </div>
          </div>
        </div>
      )}
    </>
  );
};
