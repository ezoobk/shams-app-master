import React from 'react';
import { CheckCircle2, Eye, FileText, XCircle } from 'lucide-react';
import type { AdminReceiptView } from '../../../api/superAdminApi';
import { isPdfAttachment } from '../../../api/storageApi';

interface ReceiptsReviewCardsGridProps {
  receipts: AdminReceiptView[];
  busyId: string | null;
  onPreview: (receipt: AdminReceiptView) => void;
  onApprove: (receipt: AdminReceiptView) => void;
  onReject: (receipt: AdminReceiptView) => void;
}

/** Mobile-first receipts review cards view preserving attachment preview, rejection reason, and approve/reject actions. */
export const ReceiptsReviewCardsGrid: React.FC<ReceiptsReviewCardsGridProps> = ({
  receipts,
  busyId,
  onPreview,
  onApprove,
  onReject,
}) => {
  if (receipts.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-slate-500 text-sm shadow-sm">
        لا توجد إشعارات ضمن هذا التصنيف.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
      {receipts.map((r) => {
        const isPdf = isPdfAttachment({
          data: r.receiptStorageKey || r.receiptUrl || '',
          name: r.receiptStorageKey || '',
        });

        return (
          <div
            key={r.id}
            className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm flex flex-col justify-between space-y-3"
          >
            <div className="space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-bold text-slate-800 break-words">{r.tenantName || r.tenantId}</div>
                  <div className="text-xs text-slate-500 font-mono break-all">{r.tenantSlug || '—'}</div>
                  <div className="text-[11px] text-slate-400 tabular-nums mt-0.5">
                    {new Date(r.createdAt).toLocaleString('ar-LY')}
                  </div>
                </div>

                <div className="shrink-0">
                  {r.status === 'pending_review' && (
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200">
                      معلق للمراجعة
                    </span>
                  )}
                  {r.status === 'approved' && (
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">
                      معتمد
                    </span>
                  )}
                  {r.status === 'rejected' && (
                    <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-red-50 text-red-700 border border-red-200">
                      مرفوض
                    </span>
                  )}
                </div>
              </div>

              {r.status === 'rejected' && r.rejectionReason && (
                <div className="text-[11px] text-red-700 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1.5 break-words">
                  سبب الرفض: {r.rejectionReason}
                </div>
              )}

              <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 rounded-xl p-2.5 border border-slate-100">
                <div>
                  <div className="text-[10px] text-slate-500">الباقة / المبلغ</div>
                  <div className="font-bold uppercase text-slate-800 mt-0.5">
                    {r.planCode} ({r.billingCycle})
                  </div>
                  <div className="text-xs font-black font-mono tabular-nums text-emerald-700 mt-0.5">
                    {r.amount.toFixed(0)} {r.currency}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] text-slate-500">المصرف والمرجع</div>
                  <div className="font-bold text-slate-700 mt-0.5">{r.bankName || r.paymentMethod}</div>
                  {r.bankReference && (
                    <div className="font-mono text-[11px] text-slate-500 mt-0.5 break-all">{r.bankReference}</div>
                  )}
                </div>
              </div>
            </div>

            <div className="pt-2 border-t border-slate-100 flex items-center justify-between gap-2 flex-wrap">
              <div>
                {r.receiptUrl ? (
                  <button
                    type="button"
                    onClick={() => onPreview(r)}
                    className="min-h-[38px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer"
                  >
                    {isPdf ? <FileText className="w-3.5 h-3.5 text-red-600" /> : <Eye className="w-3.5 h-3.5 text-blue-600" />}
                    <span>معاينة</span>
                  </button>
                ) : (
                  <span className="text-xs text-slate-400">بدون مرفق</span>
                )}
              </div>

              {r.status === 'pending_review' ? (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busyId === r.id}
                    onClick={() => onApprove(r)}
                    className="min-h-[38px] inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>اعتماد</span>
                  </button>
                  <button
                    type="button"
                    disabled={busyId === r.id}
                    onClick={() => onReject(r)}
                    className="min-h-[38px] inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold cursor-pointer"
                  >
                    <XCircle className="w-3.5 h-3.5" />
                    <span>رفض</span>
                  </button>
                </div>
              ) : (
                <div className="text-xs text-slate-400">المراجع: {r.reviewedBy || '—'}</div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};
