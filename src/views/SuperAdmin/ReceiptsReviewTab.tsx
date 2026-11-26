import React, { useEffect, useState } from 'react';
import { CheckCircle2, XCircle, Eye, FileText, X } from 'lucide-react';
import {
  approveAdminReceipt,
  rejectAdminReceipt,
  type AdminReceiptView,
} from '../../api/superAdminApi';
import {
  fetchPdfBlobUrl,
  isPdfAttachment,
  resolveStorageAssetUrl,
} from '../../api/storageApi';

interface ReceiptsReviewTabProps {
  receipts: AdminReceiptView[];
  statusFilter: string;
  onStatusFilterChange: (nextStatus: string) => void;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, isError?: boolean) => void;
}

export const ReceiptsReviewTab: React.FC<ReceiptsReviewTabProps> = ({
  receipts,
  statusFilter,
  onStatusFilterChange,
  onRefresh,
  onNotify,
}) => {
  const [busyId, setBusyId] = useState<string | null>(null);
  const [approveTarget, setApproveTarget] = useState<AdminReceiptView | null>(null);
  const [rejectTarget, setRejectTarget] = useState<AdminReceiptView | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const [previewReceipt, setPreviewReceipt] = useState<AdminReceiptView | null>(null);
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);

  useEffect(() => {
    if (!previewReceipt?.receiptUrl) {
      setPdfBlobUrl(null);
      setPreviewError(null);
      return;
    }

    const isPdf = isPdfAttachment({
      data: previewReceipt.receiptStorageKey || previewReceipt.receiptUrl,
      name: previewReceipt.receiptStorageKey || '',
    });
    if (!isPdf) {
      setPdfBlobUrl(null);
      setPreviewError(null);
      return;
    }

    const controller = new AbortController();
    let createdUrl: string | null = null;
    setPreviewLoading(true);
    setPreviewError(null);

    void fetchPdfBlobUrl(previewReceipt.receiptUrl, controller.signal)
      .then((blobUrl) => {
        createdUrl = blobUrl;
        setPdfBlobUrl(blobUrl);
      })
      .catch((err: unknown) => {
        if (!controller.signal.aborted) {
          setPreviewError(err instanceof Error ? err.message : 'تعذر تحميل ملف PDF.');
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setPreviewLoading(false);
      });

    return () => {
      controller.abort();
      if (createdUrl?.startsWith('blob:')) URL.revokeObjectURL(createdUrl);
    };
  }, [previewReceipt]);

  const handleConfirmApprove = async () => {
    if (!approveTarget) return;
    setBusyId(approveTarget.id);
    const res = await approveAdminReceipt(approveTarget.id);
    setBusyId(null);
    if (!res.success || !res.data) {
      onNotify(res.error || 'تعذر اعتماد إشعار السداد.', true);
      return;
    }
    onNotify(`تم اعتماد الإشعار وإصدار الفاتورة ${res.data.invoice.invoiceNumber} بنجاح.`);
    setApproveTarget(null);
    await onRefresh();
  };

  const handleConfirmReject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rejectTarget) return;
    setBusyId(rejectTarget.id);
    const res = await rejectAdminReceipt(rejectTarget.id, rejectReason.trim());
    setBusyId(null);
    if (!res.success) {
      onNotify(res.error || 'تعذر رفض الإشعار.', true);
      return;
    }
    onNotify('تم رفض إشعار السداد وتوثيق السبب في سجل التدقيق.');
    setRejectTarget(null);
    setRejectReason('');
    await onRefresh();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
        <div>
          <h3 className="font-black text-slate-800 text-base">مراجعة إشعارات التحويل البنكي</h3>
          <p className="text-xs text-slate-500">اعتماد الطلبات يُمدّد الاشتراك ويُصدر فاتورة رسمية تلقائياً</p>
        </div>
        <select
          value={statusFilter}
          onChange={(e) => onStatusFilterChange(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white font-bold text-slate-700"
        >
          <option value="all">جميع الإيصالات</option>
          <option value="pending_review">بانتظار المراجعة</option>
          <option value="approved">معتمدة</option>
          <option value="rejected">مرفوضة</option>
        </select>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full text-right text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-600">
              <th className="py-3 px-4">الشركة</th>
              <th className="py-3 px-3">الباقة / المبلغ</th>
              <th className="py-3 px-3">المصرف والمرجع</th>
              <th className="py-3 px-3">الحالة</th>
              <th className="py-3 px-3">المستند</th>
              <th className="py-3 px-4 text-center">القرار</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {receipts.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-10 text-center text-slate-500 text-sm">
                  لا توجد إشعارات ضمن هذا التصنيف.
                </td>
              </tr>
            ) : (
              receipts.map((r) => {
                const isPdf = isPdfAttachment({ data: r.receiptStorageKey || r.receiptUrl || '', name: r.receiptStorageKey || '' });
                return (
                  <tr key={r.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-800">{r.tenantName || r.tenantId}</div>
                      <div className="text-xs text-slate-500 font-mono">{r.tenantSlug || '—'}</div>
                      <div className="text-[11px] text-slate-400">{new Date(r.createdAt).toLocaleString('ar-LY')}</div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="font-bold uppercase text-slate-800">{r.planCode} ({r.billingCycle})</div>
                      <div className="text-xs font-black text-emerald-700">{r.amount.toFixed(0)} {r.currency}</div>
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-600">
                      <div className="font-bold text-slate-700">{r.bankName || r.paymentMethod}</div>
                      {r.bankReference && <div className="font-mono mt-0.5">{r.bankReference}</div>}
                    </td>
                    <td className="py-3 px-3">
                      {r.status === 'pending_review' && (
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200">معلق للمراجعة</span>
                      )}
                      {r.status === 'approved' && (
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">معتمد</span>
                      )}
                      {r.status === 'rejected' && (
                        <div>
                          <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-red-50 text-red-700 border border-red-200">مرفوض</span>
                          {r.rejectionReason && <div className="text-[11px] text-red-600 mt-1">{r.rejectionReason}</div>}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      {r.receiptUrl ? (
                        <button
                          type="button"
                          onClick={() => setPreviewReceipt(r)}
                          className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold"
                        >
                          {isPdf ? <FileText className="w-3.5 h-3.5 text-red-600" /> : <Eye className="w-3.5 h-3.5 text-blue-600" />}
                          معاينة
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">بدون مرفق</span>
                      )}
                    </td>
                    <td className="py-3 px-4">
                      {r.status === 'pending_review' ? (
                        <div className="flex items-center justify-center gap-2">
                          <button
                            type="button"
                            disabled={busyId === r.id}
                            onClick={() => setApproveTarget(r)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            اعتماد
                          </button>
                          <button
                            type="button"
                            disabled={busyId === r.id}
                            onClick={() => {
                              setRejectTarget(r);
                              setRejectReason('');
                            }}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold"
                          >
                            <XCircle className="w-3.5 h-3.5" />
                            رفض
                          </button>
                        </div>
                      ) : (
                        <div className="text-center text-xs text-slate-400">{r.reviewedBy || '—'}</div>
                      )}
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {approveTarget && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <h3 className="text-lg font-black text-slate-800">تأكيد اعتماد إشعار الدفع</h3>
            <p className="text-sm text-slate-600">
              هل تريد اعتماد إيصال <strong>{approveTarget.tenantName || approveTarget.tenantSlug}</strong> بمبلغ{' '}
              <strong>{approveTarget.amount} {approveTarget.currency}</strong> لتفعيل باقة{' '}
              <strong className="uppercase">{approveTarget.planCode}</strong> وإصدار الفاتورة الرسمية؟
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setApproveTarget(null)} className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-sm font-bold">تراجع</button>
              <button type="button" disabled={busyId === approveTarget.id} onClick={() => void handleConfirmApprove()} className="px-4 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-sm font-bold">اعتماد الآن</button>
            </div>
          </div>
        </div>
      )}

      {rejectTarget && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form onSubmit={handleConfirmReject} className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <h3 className="text-lg font-black text-red-700">رفض إشعار الدفع</h3>
            <textarea
              required
              minLength={3}
              rows={3}
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="اكتب سبب الرفض ليظهر للشركة..."
              className="w-full border border-slate-300 rounded-xl p-3 text-sm focus:ring-2 focus:ring-red-500 outline-none"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setRejectTarget(null)} className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-sm font-bold">إلغاء</button>
              <button type="submit" disabled={busyId === rejectTarget.id} className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-bold">تأكيد الرفض</button>
            </div>
          </form>
        </div>
      )}

      {previewReceipt && (
        <div className="fixed inset-0 bg-black/75 z-50 flex items-center justify-center p-4">
          <div className="bg-white rounded-2xl max-w-3xl w-full max-h-[90vh] flex flex-col overflow-hidden shadow-2xl">
            <div className="px-5 py-3 border-b border-slate-200 flex items-center justify-between">
              <div className="font-black text-slate-800 text-sm">
                معاينة إشعار: {previewReceipt.tenantName || previewReceipt.tenantSlug} — {previewReceipt.bankReference || ''}
              </div>
              <button type="button" onClick={() => setPreviewReceipt(null)} className="p-1.5 rounded-lg hover:bg-slate-100 text-slate-600">
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-4 flex-1 overflow-auto bg-slate-100 flex items-center justify-center min-h-[400px]">
              {previewLoading ? (
                <div className="text-sm font-bold text-slate-600">جارٍ تحميل المستند الآمن...</div>
              ) : previewError ? (
                <div className="text-sm font-bold text-red-600">{previewError}</div>
              ) : pdfBlobUrl ? (
                <iframe src={pdfBlobUrl} title="معاينة PDF الإيصال" className="w-full h-[65vh] rounded-lg bg-white border border-slate-200" />
              ) : previewReceipt.receiptUrl ? (
                <img
                  src={resolveStorageAssetUrl(previewReceipt.receiptUrl)}
                  alt="إشعار التحويل البنكي"
                  className="max-w-full max-h-[65vh] object-contain rounded-lg shadow"
                />
              ) : null}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
