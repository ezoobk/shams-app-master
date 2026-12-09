import React from 'react';
import { CheckCircle2, Eye, FileText, XCircle } from 'lucide-react';
import type { AdminReceiptView } from '../../../api/superAdminApi';
import { isPdfAttachment } from '../../../api/storageApi';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';

interface ReceiptsReviewCardsGridProps {
  receipts: AdminReceiptView[];
  busyId: string | null;
  onPreview: (receipt: AdminReceiptView) => void;
  onApprove: (receipt: AdminReceiptView) => void;
  onReject: (receipt: AdminReceiptView) => void;
}

/** Review state of a bank-transfer receipt. */
export const ReceiptStatusBadge: React.FC<{ status: AdminReceiptView['status'] }> = ({ status }) =>
  status === 'pending_review' ? (
    <Badge tone="warning">معلق للمراجعة</Badge>
  ) : status === 'approved' ? (
    <Badge tone="success">معتمد</Badge>
  ) : status === 'rejected' ? (
    <Badge tone="danger">مرفوض</Badge>
  ) : null;

/** Preview button for a receipt attachment (PDF or image), or a "no attachment" note. */
export const ReceiptPreviewButton: React.FC<{
  receipt: AdminReceiptView;
  onPreview: (r: AdminReceiptView) => void;
}> = ({ receipt, onPreview }) => {
  if (!receipt.receiptUrl) return <span className="text-xs text-ink-muted">بدون مرفق</span>;
  const isPdf = isPdfAttachment({
    data: receipt.receiptStorageKey || receipt.receiptUrl || '',
    name: receipt.receiptStorageKey || '',
  });
  return (
    <Button size="sm" variant="secondary" icon={isPdf ? FileText : Eye} onClick={() => onPreview(receipt)}>
      معاينة
    </Button>
  );
};

/** Approve / reject buttons for a pending receipt. */
export const ReceiptDecisionButtons: React.FC<{
  receipt: AdminReceiptView;
  busyId: string | null;
  onApprove: (r: AdminReceiptView) => void;
  onReject: (r: AdminReceiptView) => void;
}> = ({ receipt, busyId, onApprove, onReject }) => (
  <div className="flex items-center gap-2">
    <Button size="sm" icon={CheckCircle2} disabled={busyId === receipt.id} onClick={() => onApprove(receipt)}>
      اعتماد
    </Button>
    <Button
      size="sm"
      variant="ghost"
      icon={XCircle}
      className="text-danger-ink"
      disabled={busyId === receipt.id}
      onClick={() => onReject(receipt)}
    >
      رفض
    </Button>
  </div>
);

/** Mobile-first receipts review cards view preserving attachment preview, rejection reason, and approve/reject actions. */
export const ReceiptsReviewCardsGrid: React.FC<ReceiptsReviewCardsGridProps> = ({
  receipts,
  busyId,
  onPreview,
  onApprove,
  onReject,
}) => {
  if (receipts.length === 0) {
    return <Card className="text-center text-ink-muted text-sm">لا توجد إشعارات ضمن هذا التصنيف.</Card>;
  }

  return (
    <ul className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
      {receipts.map((r) => (
        <li key={r.id}>
          <Card as="article" className="h-full flex flex-col justify-between gap-3">
            <div className="space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-bold text-ink break-words">{r.tenantName || r.tenantId}</p>
                  <p className="text-xs text-ink-muted font-mono break-all">
                    <bdi>{r.tenantSlug || '—'}</bdi>
                  </p>
                  <p className="text-xs text-ink-muted tabular-nums mt-0.5">
                    {new Date(r.createdAt).toLocaleString('ar-LY')}
                  </p>
                </div>
                <div className="shrink-0">
                  <ReceiptStatusBadge status={r.status} />
                </div>
              </div>

              {r.status === 'rejected' && r.rejectionReason && (
                <p className="text-xs text-danger-ink bg-danger-soft rounded-control px-2.5 py-1.5 break-words">
                  سبب الرفض: {r.rejectionReason}
                </p>
              )}

              <dl className="grid grid-cols-2 gap-2 text-xs bg-surface-muted rounded-control p-2.5">
                <div>
                  <dt className="text-xs text-ink-muted">الباقة / المبلغ</dt>
                  <dd className="font-bold uppercase text-ink mt-0.5">
                    {r.planCode} ({r.billingCycle})
                  </dd>
                  <dd className="text-xs font-bold tabular-nums text-success-ink mt-0.5">
                    {r.amount.toFixed(0)} {r.currency}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs text-ink-muted">المصرف والمرجع</dt>
                  <dd className="font-bold text-ink mt-0.5">{r.bankName || r.paymentMethod}</dd>
                  {r.bankReference && (
                    <dd className="font-mono text-xs text-ink-muted mt-0.5 break-all">
                      <bdi>{r.bankReference}</bdi>
                    </dd>
                  )}
                </div>
              </dl>
            </div>

            <div className="pt-2 border-t border-border-subtle flex items-center justify-between gap-2 flex-wrap">
              <ReceiptPreviewButton receipt={r} onPreview={onPreview} />
              {r.status === 'pending_review' ? (
                <ReceiptDecisionButtons receipt={r} busyId={busyId} onApprove={onApprove} onReject={onReject} />
              ) : (
                <span className="text-xs text-ink-muted">المراجع: {r.reviewedBy || '—'}</span>
              )}
            </div>
          </Card>
        </li>
      ))}
    </ul>
  );
};
