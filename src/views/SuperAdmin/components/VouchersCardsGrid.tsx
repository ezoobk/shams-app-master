import React from 'react';
import type { VoucherRecordView } from '../../../api/superAdminApi';

interface VouchersCardsGridProps {
  vouchers: VoucherRecordView[];
}

/** Mobile-first vouchers history cards view preserving code prefix, plan, status, beneficiary tenant, and creation date. */
export const VouchersCardsGrid: React.FC<VouchersCardsGridProps> = ({ vouchers }) => {
  if (vouchers.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-slate-500 text-sm shadow-sm">
        لا توجد قسائم مسجلة حتى الآن.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
      {vouchers.map((v) => (
        <div key={v.id} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="font-mono font-bold text-slate-800 text-sm">{v.codePrefix}••••</div>
              <div className="text-xs text-slate-700 mt-0.5 tabular-nums">
                <span className="font-bold uppercase">{v.planCode}</span> ({v.durationDays} يوم)
              </div>
            </div>
            {v.isRedeemed ? (
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-700 border border-slate-300 shrink-0">
                مستخدمة
              </span>
            ) : (
              <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 shrink-0">
                متاحة للتفعيل
              </span>
            )}
          </div>

          <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50 rounded-xl p-2.5 border border-slate-100">
            <div>
              <div className="text-[10px] text-slate-500">الشركة المستفيدة</div>
              <div className="font-bold text-slate-700 mt-0.5 break-words">
                {v.redeemedTenantName ? `${v.redeemedTenantName} (${v.redeemedTenantSlug})` : '—'}
              </div>
            </div>
            <div>
              <div className="text-[10px] text-slate-500">تاريخ الإنشاء</div>
              <div className="font-mono tabular-nums text-slate-600 mt-0.5">
                {new Date(v.createdAt).toLocaleDateString('ar-LY')}
              </div>
            </div>
          </div>
        </div>
      ))}
    </div>
  );
};
