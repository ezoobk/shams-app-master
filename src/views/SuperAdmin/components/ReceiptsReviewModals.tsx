import React from 'react';
import { CheckCircle2, XCircle } from 'lucide-react';
import { Modal } from '../../../components/ui/Modal';
import { Button } from '../../../components/ui/Button';
import { Field, Textarea } from '../../../components/ui/Field';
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

/** Approve confirmation, rejection reason, and attachment preview modals on the shared Modal (Escape and focus handled there). */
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
  return (
    <>
      <Modal
        isOpen={Boolean(approveTarget)}
        onClose={onCloseApprove}
        size="sm"
        title="تأكيد اعتماد إشعار الدفع"
        footer={
          <>
            <Button variant="secondary" onClick={onCloseApprove}>
              تراجع
            </Button>
            <Button
              icon={CheckCircle2}
              loading={approveTarget ? busyId === approveTarget.id : false}
              onClick={onConfirmApprove}
            >
              اعتماد الآن
            </Button>
          </>
        }
      >
        {approveTarget && (
          <p className="text-sm text-ink leading-relaxed">
            هل تريد اعتماد إيصال <strong>{approveTarget.tenantName || approveTarget.tenantSlug}</strong> بمبلغ{' '}
            <strong className="tabular-nums">
              {approveTarget.amount} {approveTarget.currency}
            </strong>{' '}
            لتفعيل باقة <strong className="uppercase">{approveTarget.planCode}</strong> وإصدار الفاتورة الرسمية؟
          </p>
        )}
      </Modal>

      <Modal
        isOpen={Boolean(rejectTarget)}
        onClose={onCloseReject}
        size="sm"
        title="رفض إشعار الدفع"
        footer={
          <>
            <Button variant="secondary" onClick={onCloseReject}>
              إلغاء
            </Button>
            <Button
              type="submit"
              form="receipt-reject-form"
              variant="danger"
              icon={XCircle}
              loading={rejectTarget ? busyId === rejectTarget.id : false}
            >
              تأكيد الرفض
            </Button>
          </>
        }
      >
        <form id="receipt-reject-form" onSubmit={onConfirmReject}>
          <Field label="سبب الرفض" required hint="يظهر هذا السبب للشركة.">
            {({ id, describedBy }) => (
              <Textarea
                id={id}
                aria-describedby={describedBy}
                data-autofocus
                required
                minLength={3}
                rows={3}
                value={rejectReason}
                onChange={(e) => onRejectReasonChange(e.target.value)}
                placeholder="اكتب سبب الرفض ليظهر للشركة..."
              />
            )}
          </Field>
        </form>
      </Modal>

      <Modal
        isOpen={Boolean(previewReceipt)}
        onClose={onClosePreview}
        size="lg"
        title={
          previewReceipt ? (
            <span className="truncate">
              معاينة إشعار: {previewReceipt.tenantName || previewReceipt.tenantSlug}
              {previewReceipt.bankReference ? (
                <>
                  {' '}
                  — <bdi>{previewReceipt.bankReference}</bdi>
                </>
              ) : null}
            </span>
          ) : (
            'معاينة إشعار'
          )
        }
      >
        {previewReceipt && (
          <div className="bg-surface-muted rounded-control flex items-center justify-center min-h-[280px] sm:min-h-[400px] p-2">
            {previewLoading ? (
              <p role="status" className="text-sm font-medium text-ink-muted">
                جارٍ تحميل المستند الآمن...
              </p>
            ) : previewError ? (
              <p role="alert" className="text-sm font-bold text-danger-ink">
                {previewError}
              </p>
            ) : pdfBlobUrl ? (
              <iframe
                src={pdfBlobUrl}
                title="معاينة PDF الإيصال"
                className="w-full h-[65dvh] rounded-control bg-surface-card border border-border-subtle"
              />
            ) : previewReceipt.receiptUrl ? (
              <img
                src={resolveStorageAssetUrl(previewReceipt.receiptUrl)}
                alt="إشعار التحويل البنكي"
                className="max-w-full max-h-[65dvh] object-contain rounded-control shadow-card"
              />
            ) : null}
          </div>
        )}
      </Modal>
    </>
  );
};
