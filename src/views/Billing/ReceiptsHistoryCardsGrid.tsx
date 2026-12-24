import React from 'react';
import { ExternalLink } from 'lucide-react';
import type { PaymentReceiptView } from '../../api/subscriptionApi';
import { resolveStorageAssetUrl } from '../../api/storageApi';
import { buttonClasses } from '../../components/ui/uiClasses';
import { BillingFact, ReceiptStatusBadge } from './BillingParts';
import { cycleLabel, formatDateAr, methodLabel } from './billingLabels';

interface ReceiptsHistoryCardsGridProps {
  receipts: PaymentReceiptView[];
}

/** Mobile-first payment receipts history cards preserving status, rejection reason, amount, and attachment link. */
export const ReceiptsHistoryCardsGrid: React.FC<ReceiptsHistoryCardsGridProps> = ({ receipts }) => (
  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
    {receipts.map((item) => {
      const assetUrl = resolveStorageAssetUrl(item.receiptUrl);

      return (
        <article
          key={item.id}
          className="rounded-card border border-border-subtle bg-surface-card p-4 flex flex-col justify-between gap-3"
        >
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="font-semibold text-ink text-sm">{methodLabel(item.paymentMethod)}</div>
                <div className="text-[11px] text-ink-muted mt-0.5">
                  <span className="whitespace-nowrap">{formatDateAr(item.createdAt)}</span>
                </div>
              </div>
              <ReceiptStatusBadge status={item.status} />
            </div>

            {item.status === 'rejected' && item.rejectionReason && (
              <div className="text-[11px] text-danger-ink bg-danger-soft rounded-control px-2.5 py-1.5 break-words">
                سبب الرفض: {item.rejectionReason}
              </div>
            )}

            <div className="rounded-control bg-surface-muted p-2.5 grid grid-cols-2 gap-x-3 gap-y-2.5">
              <BillingFact label="الباقة / الدورة">
                <span className="uppercase">{item.planCode}</span>{' '}
                <span className="font-normal text-ink-muted">({cycleLabel(item.billingCycle)})</span>
              </BillingFact>
              <BillingFact label="المبلغ">
                <span className="font-mono tabular-nums whitespace-nowrap">
                  {item.amount.toFixed(0)} {item.currency}
                </span>
              </BillingFact>
              <BillingFact label="المصرف / المرجع" className="col-span-2">
                {item.bankName || '—'}
                {item.bankReference && (
                  <div className="text-[11px] font-normal text-ink-muted break-all">
                    <span className="font-mono" dir="ltr">
                      {item.bankReference}
                    </span>
                  </div>
                )}
                {item.notes && <div className="text-[11px] font-normal text-ink-muted break-words whitespace-pre-line">{item.notes}</div>}
              </BillingFact>
            </div>
          </div>

          {assetUrl ? (
            <a
              href={assetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonClasses({ variant: 'secondary', size: 'sm', fullWidth: true })}
            >
              <ExternalLink className="w-3.5 h-3.5" aria-hidden="true" />
              عرض الإشعار
            </a>
          ) : (
            <span className="text-xs text-ink-muted text-center">لا يوجد مرفق</span>
          )}
        </article>
      );
    })}
  </div>
);
