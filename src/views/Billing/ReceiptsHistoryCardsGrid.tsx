import React from 'react';
import { CheckCircle2, Clock, ExternalLink, XCircle } from 'lucide-react';
import type { PaymentReceiptView } from '../../api/subscriptionApi';
import { resolveStorageAssetUrl } from '../../api/storageApi';

interface ReceiptsHistoryCardsGridProps {
  receipts: PaymentReceiptView[];
  methodLabels: Record<string, string>;
  cycleLabels: Record<string, string>;
}

/** Mobile-first payment receipts history cards preserving status, rejection reason, amount, and attachment link. */
export const ReceiptsHistoryCardsGrid: React.FC<ReceiptsHistoryCardsGridProps> = ({
  receipts,
  methodLabels,
  cycleLabels,
}) => (
  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
    {receipts.map((item) => {
      const assetUrl = resolveStorageAssetUrl(item.receiptUrl);

      return (
        <div
          key={item.id}
          className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4 flex flex-col justify-between space-y-3"
        >
          <div className="space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="font-bold text-slate-800 text-sm">
                  {methodLabels[item.paymentMethod] || item.paymentMethod}
                </div>
                <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                  {new Date(item.createdAt).toLocaleDateString('ar-LY')}
                </div>
              </div>

              {item.status === 'approved' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 text-xs font-bold shrink-0">
                  <CheckCircle2 className="w-3.5 h-3.5" />
                  معتمد
                </span>
              )}
              {item.status === 'pending_review' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 px-2.5 py-0.5 text-xs font-bold shrink-0">
                  <Clock className="w-3.5 h-3.5" />
                  بانتظار المراجعة
                </span>
              )}
              {item.status === 'rejected' && (
                <span className="inline-flex items-center gap-1 rounded-full bg-red-50 text-red-700 border border-red-200 px-2.5 py-0.5 text-xs font-bold shrink-0">
                  <XCircle className="w-3.5 h-3.5" />
                  مرفوض
                </span>
              )}
            </div>

            {item.status === 'rejected' && item.rejectionReason && (
              <div className="text-[11px] text-red-700 bg-red-50 border border-red-200 rounded-lg px-2.5 py-1.5 break-words">
                سبب الرفض: {item.rejectionReason}
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 text-xs bg-white rounded-xl p-2.5 border border-slate-200/70">
              <div>
                <div className="text-[10px] text-slate-500">الباقة / الدورة</div>
                <div className="font-bold text-slate-800 mt-0.5">
                  <span className="uppercase">{item.planCode}</span>{' '}
                  <span className="font-normal text-slate-500">({cycleLabels[item.billingCycle] || item.billingCycle})</span>
                </div>
              </div>
              <div>
                <div className="text-[10px] text-slate-500">المبلغ</div>
                <div className="font-black font-mono tabular-nums text-slate-900 mt-0.5">
                  {item.amount.toFixed(0)} {item.currency}
                </div>
              </div>
            </div>

            <div className="text-xs text-slate-600 bg-white rounded-xl p-2.5 border border-slate-200/70 space-y-1">
              <div className="font-bold text-slate-700">{item.bankName || '—'}</div>
              {item.bankReference && (
                <div className="font-mono text-[11px] text-slate-500 break-all">{item.bankReference}</div>
              )}
              {item.notes && <div className="text-[11px] text-slate-500 break-words">{item.notes}</div>}
            </div>
          </div>

          <div className="pt-2 border-t border-slate-200/70 flex justify-end">
            {assetUrl ? (
              <a
                href={assetUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full min-h-[38px] inline-flex items-center justify-center gap-1.5 rounded-xl bg-white hover:bg-blue-50 text-xs font-bold text-blue-600 hover:text-blue-800 border border-slate-200 px-3 py-1.5 transition-colors"
              >
                <ExternalLink className="w-3.5 h-3.5" />
                <span>عرض الإشعار</span>
              </a>
            ) : (
              <span className="text-xs text-slate-400">لا يوجد مرفق</span>
            )}
          </div>
        </div>
      );
    })}
  </div>
);
