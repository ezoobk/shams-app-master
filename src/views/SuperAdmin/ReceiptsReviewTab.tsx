import React, { useEffect, useState } from 'react';
import { CheckCircle2, Eye, FileText, XCircle } from 'lucide-react';
import {
  approveAdminReceipt,
  rejectAdminReceipt,
  type AdminReceiptView,
} from '../../api/superAdminApi';
import { fetchPdfBlobUrl, isPdfAttachment } from '../../api/storageApi';
import type { ResponsiveViewMode } from '../../hooks/useResponsiveViewMode';
import { SuperAdminViewModeToggle } from './components/SuperAdminViewModeToggle';
import { ReceiptsReviewCardsGrid } from './components/ReceiptsReviewCardsGrid';
import { ReceiptsReviewModals } from './components/ReceiptsReviewModals';

interface ReceiptsReviewTabProps {
  receipts: AdminReceiptView[];
  statusFilter: string;
  onStatusFilterChange: (nextStatus: string) => void;
  viewMode: ResponsiveViewMode;
  onViewModeChange: (mode: ResponsiveViewMode) => void;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, isError?: boolean) => void;
}

export const ReceiptsReviewTab: React.FC<ReceiptsReviewTabProps> = ({
  receipts,
  statusFilter,
  onStatusFilterChange,
  viewMode,
  onViewModeChange,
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
      <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center justify-between gap-3 bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200 shadow-sm">
        <div>
          <h3 className="font-black text-slate-800 text-base">مراجعة إشعارات التحويل البنكي</h3>
          <p className="text-xs text-slate-500">اعتماد الطلبات يُمدّد الاشتراك ويُصدر فاتورة رسمية تلقائياً</p>
        </div>
        <div className="flex items-center justify-between sm:justify-end gap-2.5 flex-wrap">
          <select
            value={statusFilter}
            onChange={(e) => onStatusFilterChange(e.target.value)}
            className="min-h-[38px] px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white font-bold text-slate-700 flex-1 sm:flex-initial"
          >
            <option value="all">جميع الإيصالات</option>
            <option value="pending_review">بانتظار المراجعة</option>
            <option value="approved">معتمدة</option>
            <option value="rejected">مرفوضة</option>
          </select>
          <SuperAdminViewModeToggle viewMode={viewMode} onChange={onViewModeChange} />
        </div>
      </div>

      {viewMode === 'table' ? (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
          <table className="w-full text-start text-sm">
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
                        <div className="text-[11px] text-slate-400 tabular-nums">{new Date(r.createdAt).toLocaleString('ar-LY')}</div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="font-bold uppercase text-slate-800">{r.planCode} ({r.billingCycle})</div>
                        <div className="text-xs font-black font-mono tabular-nums text-emerald-700">{r.amount.toFixed(0)} {r.currency}</div>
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
                            className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-xs font-bold cursor-pointer"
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
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold cursor-pointer"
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
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-red-50 hover:bg-red-100 text-red-700 text-xs font-bold cursor-pointer"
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
      ) : (
        <ReceiptsReviewCardsGrid
          receipts={receipts}
          busyId={busyId}
          onPreview={setPreviewReceipt}
          onApprove={setApproveTarget}
          onReject={(r) => {
            setRejectTarget(r);
            setRejectReason('');
          }}
        />
      )}

      <ReceiptsReviewModals
        approveTarget={approveTarget}
        onCloseApprove={() => setApproveTarget(null)}
        onConfirmApprove={() => void handleConfirmApprove()}
        rejectTarget={rejectTarget}
        rejectReason={rejectReason}
        onRejectReasonChange={setRejectReason}
        onCloseReject={() => setRejectTarget(null)}
        onConfirmReject={(e) => void handleConfirmReject(e)}
        previewReceipt={previewReceipt}
        previewLoading={previewLoading}
        previewError={previewError}
        pdfBlobUrl={pdfBlobUrl}
        onClosePreview={() => setPreviewReceipt(null)}
        busyId={busyId}
      />
    </div>
  );
};
