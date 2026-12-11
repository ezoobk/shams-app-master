import React, { useEffect, useState } from 'react';
import { approveAdminReceipt, rejectAdminReceipt, type AdminReceiptView } from '../../api/superAdminApi';
import { fetchPdfBlobUrl, isPdfAttachment } from '../../api/storageApi';
import type { ResponsiveViewMode } from '../../hooks/useResponsiveViewMode';
import { SuperAdminViewModeToggle } from './components/SuperAdminViewModeToggle';
import {
  ReceiptDecisionButtons,
  ReceiptPreviewButton,
  ReceiptsReviewCardsGrid,
  ReceiptStatusBadge,
} from './components/ReceiptsReviewCardsGrid';
import { Card } from '../../components/ui/Card';
import { Select } from '../../components/ui/Field';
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

  const openReject = (r: AdminReceiptView) => {
    setRejectTarget(r);
    setRejectReason('');
  };

  return (
    <div className="space-y-4">
      <Card className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center justify-between gap-3">
        <div>
          <h2 className="font-bold text-ink text-base">مراجعة إشعارات التحويل البنكي</h2>
          <p className="text-xs text-ink-muted">اعتماد الطلبات يُمدّد الاشتراك ويُصدر فاتورة رسمية تلقائياً</p>
        </div>
        <div className="flex items-center justify-between sm:justify-end gap-2.5 flex-wrap">
          <Select
            aria-label="تصفية حسب الحالة"
            value={statusFilter}
            onChange={(e) => onStatusFilterChange(e.target.value)}
            className="flex-1 sm:flex-initial sm:w-48"
          >
            <option value="all">جميع الإيصالات</option>
            <option value="pending_review">بانتظار المراجعة</option>
            <option value="approved">معتمدة</option>
            <option value="rejected">مرفوضة</option>
          </Select>
          <SuperAdminViewModeToggle viewMode={viewMode} onChange={onViewModeChange} />
        </div>
      </Card>

      {viewMode === 'table' ? (
        <Card flush>
          <div className="relative overflow-x-auto">
            <table className="w-full text-start text-sm min-w-[56rem]">
              <thead>
                <tr className="border-b border-border-subtle bg-surface-muted text-xs text-ink-muted">
                  <th className="py-3 px-4 text-start">الشركة</th>
                  <th className="py-3 px-3 text-start">الباقة / المبلغ</th>
                  <th className="py-3 px-3 text-start">المصرف والمرجع</th>
                  <th className="py-3 px-3 text-start">الحالة</th>
                  <th className="py-3 px-3 text-start">المستند</th>
                  <th className="py-3 px-4 text-center">القرار</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {receipts.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 text-center text-ink-muted text-sm">
                      لا توجد إشعارات ضمن هذا التصنيف.
                    </td>
                  </tr>
                ) : (
                  receipts.map((r) => (
                    <tr key={r.id} className="hover:bg-surface-muted/50">
                      <td className="py-3 px-4">
                        <p className="font-bold text-ink">{r.tenantName || r.tenantId}</p>
                        <p className="text-xs text-ink-muted font-mono">
                          <bdi>{r.tenantSlug || '—'}</bdi>
                        </p>
                        <p className="text-xs text-ink-muted tabular-nums">
                          {new Date(r.createdAt).toLocaleString('ar-LY')}
                        </p>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <p className="font-bold uppercase text-ink">
                          {r.planCode} ({r.billingCycle})
                        </p>
                        <p className="text-xs font-bold tabular-nums text-success-ink">
                          {r.amount.toFixed(0)} {r.currency}
                        </p>
                      </td>
                      <td className="py-3 px-3 text-xs text-ink-muted">
                        <p className="font-bold text-ink">{r.bankName || r.paymentMethod}</p>
                        {r.bankReference && (
                          <p className="font-mono mt-0.5">
                            <bdi>{r.bankReference}</bdi>
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <ReceiptStatusBadge status={r.status} />
                        {r.status === 'rejected' && r.rejectionReason && (
                          <p className="text-xs text-danger-ink mt-1">{r.rejectionReason}</p>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <ReceiptPreviewButton receipt={r} onPreview={setPreviewReceipt} />
                      </td>
                      <td className="py-3 px-4">
                        {r.status === 'pending_review' ? (
                          <div className="flex justify-center">
                            <ReceiptDecisionButtons
                              receipt={r}
                              busyId={busyId}
                              onApprove={setApproveTarget}
                              onReject={openReject}
                            />
                          </div>
                        ) : (
                          <p className="text-center text-xs text-ink-muted">{r.reviewedBy || '—'}</p>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <ReceiptsReviewCardsGrid
          receipts={receipts}
          busyId={busyId}
          onPreview={setPreviewReceipt}
          onApprove={setApproveTarget}
          onReject={openReject}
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
