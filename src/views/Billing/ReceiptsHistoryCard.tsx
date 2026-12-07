import React from 'react';
import { Clock, CheckCircle2, XCircle, ExternalLink, Receipt } from 'lucide-react';
import type { PaymentReceiptView } from '../../api/subscriptionApi';
import { resolveStorageAssetUrl } from '../../api/storageApi';
import type { ResponsiveViewMode } from '../../hooks/useResponsiveViewMode';
import { BillingViewModeToggle } from './BillingViewModeToggle';
import { ReceiptsHistoryCardsGrid } from './ReceiptsHistoryCardsGrid';

interface ReceiptsHistoryCardProps {
  receipts: PaymentReceiptView[];
  loading: boolean;
  viewMode: ResponsiveViewMode;
  onViewModeChange: (mode: ResponsiveViewMode) => void;
}

const METHOD_LABELS: Record<string, string> = {
  bank_transfer: 'تحويل مصرفي',
  voucher: 'قسيمة تفعيل',
  tadawul: 'تداول',
  sadad: 'سداد',
  edfa3ly: 'إدفع لي',
};

const CYCLE_LABELS: Record<string, string> = {
  monthly: 'شهري',
  quarterly: 'ربع سنوي',
  semiannual: 'نصف سنوي',
  yearly: 'سنوي',
};

export const ReceiptsHistoryCard: React.FC<ReceiptsHistoryCardProps> = ({
  receipts,
  loading,
  viewMode,
  onViewModeChange,
}) => {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 sm:p-5">
      <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center shrink-0">
            <Receipt className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-black text-slate-800">سجل طلبات السداد والتفعيل</h3>
            <p className="text-xs text-slate-500">متابعة حالة إشعارات التحويل المصرفي والقسائم المفعّلة</p>
          </div>
        </div>
        <div className="flex items-center gap-2.5 flex-wrap">
          <span className="text-xs font-bold bg-slate-100 text-slate-700 px-3 py-1 rounded-full tabular-nums">
            {receipts.length} عمليات
          </span>
          <BillingViewModeToggle viewMode={viewMode} onChange={onViewModeChange} />
        </div>
      </div>

      {loading ? (
        <div className="text-center py-8 text-sm text-slate-500">جارٍ تحميل السجل...</div>
      ) : receipts.length === 0 ? (
        <div className="text-center py-8 text-sm text-slate-500 bg-slate-50 rounded-xl border border-dashed border-slate-200">
          لا توجد إشعارات دفع أو قسائم مسجلة حتى الآن.
        </div>
      ) : viewMode === 'table' ? (
        <div className="overflow-x-auto">
          <table className="w-full text-start text-sm">
            <thead>
              <tr className="border-b border-slate-200 text-xs font-bold text-slate-500">
                <th className="py-2.5 px-3">التاريخ</th>
                <th className="py-2.5 px-3">الطريقة</th>
                <th className="py-2.5 px-3">الباقة / الدورة</th>
                <th className="py-2.5 px-3">المرجع / المصرف</th>
                <th className="py-2.5 px-3">المبلغ</th>
                <th className="py-2.5 px-3">الحالة</th>
                <th className="py-2.5 px-3">الإشعار</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {receipts.map((item) => {
                const assetUrl = resolveStorageAssetUrl(item.receiptUrl);
                return (
                  <tr key={item.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-3 text-xs text-slate-600 whitespace-nowrap font-mono tabular-nums">
                      {new Date(item.createdAt).toLocaleDateString('ar-LY')}
                    </td>
                    <td className="py-3 px-3 font-bold text-slate-800">
                      {METHOD_LABELS[item.paymentMethod] || item.paymentMethod}
                    </td>
                    <td className="py-3 px-3 text-slate-700">
                      <span className="font-bold uppercase">{item.planCode}</span>{' '}
                      <span className="text-xs text-slate-500">({CYCLE_LABELS[item.billingCycle] || item.billingCycle})</span>
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-600">
                      {item.bankName || '—'}
                      {item.bankReference && (
                        <div className="font-mono text-[11px] text-slate-500 mt-0.5">
                          {item.bankReference}
                        </div>
                      )}
                      {item.notes && <div className="text-[11px] text-slate-500 mt-0.5">{item.notes}</div>}
                    </td>
                    <td className="py-3 px-3 font-bold font-mono tabular-nums text-slate-800 whitespace-nowrap">
                      {item.amount.toFixed(0)} {item.currency}
                    </td>
                    <td className="py-3 px-3">
                      {item.status === 'approved' && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 px-2.5 py-0.5 text-xs font-bold">
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          معتمد
                        </span>
                      )}
                      {item.status === 'pending_review' && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 text-amber-800 border border-amber-200 px-2.5 py-0.5 text-xs font-bold">
                          <Clock className="w-3.5 h-3.5" />
                          بانتظار المراجعة
                        </span>
                      )}
                      {item.status === 'rejected' && (
                        <div>
                          <span className="inline-flex items-center gap-1 rounded-full bg-red-50 text-red-700 border border-red-200 px-2.5 py-0.5 text-xs font-bold">
                            <XCircle className="w-3.5 h-3.5" />
                            مرفوض
                          </span>
                          {item.rejectionReason && (
                            <div className="text-[11px] text-red-600 mt-1">{item.rejectionReason}</div>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      {assetUrl ? (
                        <a
                          href={assetUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 text-xs font-bold text-blue-600 hover:text-blue-800"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          عرض
                        </a>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      ) : (
        <ReceiptsHistoryCardsGrid
          receipts={receipts}
          methodLabels={METHOD_LABELS}
          cycleLabels={CYCLE_LABELS}
        />
      )}
    </div>
  );
};
