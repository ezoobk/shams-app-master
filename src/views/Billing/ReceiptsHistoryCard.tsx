import React from 'react';
import { ExternalLink, Receipt } from 'lucide-react';
import type { PaymentReceiptView } from '../../api/subscriptionApi';
import { resolveStorageAssetUrl } from '../../api/storageApi';
import type { ResponsiveViewMode } from '../../hooks/useResponsiveViewMode';
import { Badge } from '../../components/ui/Badge';
import { Card, CardHeader } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { BillingViewModeToggle } from './BillingViewModeToggle';
import { ReceiptsHistoryCardsGrid } from './ReceiptsHistoryCardsGrid';
import { BillingLoading, ReceiptStatusBadge } from './BillingParts';
import { cycleLabel, formatDateAr, methodLabel } from './billingLabels';

interface ReceiptsHistoryCardProps {
  receipts: PaymentReceiptView[];
  loading: boolean;
  viewMode: ResponsiveViewMode;
  onViewModeChange: (mode: ResponsiveViewMode) => void;
}

const TH = 'py-2.5 px-3 text-start text-xs font-semibold text-ink-muted whitespace-nowrap';

export const ReceiptsHistoryCard: React.FC<ReceiptsHistoryCardProps> = ({
  receipts,
  loading,
  viewMode,
  onViewModeChange,
}) => (
  <Card flush>
    <CardHeader
      divided
      title="سجل طلبات السداد والتفعيل"
      description="متابعة حالة إشعارات التحويل المصرفي والقسائم المفعّلة"
      icon={Receipt}
      actions={
        <>
          <Badge tone="neutral">
            <span className="tabular-nums">{receipts.length}</span> عمليات
          </Badge>
          <BillingViewModeToggle viewMode={viewMode} onChange={onViewModeChange} />
        </>
      }
    />

    {loading ? (
      <BillingLoading label="جارٍ تحميل السجل..." />
    ) : receipts.length === 0 ? (
      <div className="p-4 sm:p-5">
        <EmptyState icon={Receipt} title="لا توجد إشعارات دفع أو قسائم مسجلة حتى الآن" />
      </div>
    ) : viewMode === 'table' ? (
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-surface-muted">
            <tr>
              <th className={TH}>التاريخ</th>
              <th className={TH}>الطريقة</th>
              <th className={TH}>الباقة / الدورة</th>
              <th className={TH}>المرجع / المصرف</th>
              <th className={TH}>المبلغ</th>
              <th className={TH}>الحالة</th>
              <th className={TH}>الإشعار</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle">
            {receipts.map((item) => {
              const assetUrl = resolveStorageAssetUrl(item.receiptUrl);
              return (
                <tr key={item.id} className="hover:bg-surface-muted/60">
                  <td className="py-3 px-3 text-xs text-ink-muted whitespace-nowrap">
                    <span className="whitespace-nowrap">{formatDateAr(item.createdAt)}</span>
                  </td>
                  <td className="py-3 px-3 font-semibold text-ink whitespace-nowrap">{methodLabel(item.paymentMethod)}</td>
                  <td className="py-3 px-3 text-ink">
                    <span className="font-semibold uppercase">{item.planCode}</span>{' '}
                    <span className="text-xs text-ink-muted">({cycleLabel(item.billingCycle)})</span>
                  </td>
                  <td className="py-3 px-3 text-xs text-ink">
                    {item.bankName || '—'}
                    {item.bankReference && (
                      <div className="text-[11px] text-ink-muted mt-0.5">
                        <span className="font-mono" dir="ltr">
                          {item.bankReference}
                        </span>
                      </div>
                    )}
                    {item.notes && <div className="text-[11px] text-ink-muted mt-0.5 whitespace-pre-line">{item.notes}</div>}
                  </td>
                  <td className="py-3 px-3 font-semibold font-mono tabular-nums text-ink whitespace-nowrap">
                    {item.amount.toFixed(0)} {item.currency}
                  </td>
                  <td className="py-3 px-3">
                    <ReceiptStatusBadge status={item.status} />
                    {item.status === 'rejected' && item.rejectionReason && (
                      <div className="text-[11px] text-danger-ink mt-1 max-w-[220px]">{item.rejectionReason}</div>
                    )}
                  </td>
                  <td className="py-3 px-3">
                    {assetUrl ? (
                      <a
                        href={assetUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-semibold text-brand-ink hover:underline whitespace-nowrap"
                      >
                        <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
                        عرض
                      </a>
                    ) : (
                      <span className="text-xs text-ink-muted">—</span>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    ) : (
      <div className="p-4 sm:p-5">
        <ReceiptsHistoryCardsGrid receipts={receipts} />
      </div>
    )}
  </Card>
);
