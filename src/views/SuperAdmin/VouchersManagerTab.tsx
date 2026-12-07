import React, { useState } from 'react';
import { Ticket, Copy, Check, AlertTriangle, PlusCircle } from 'lucide-react';
import {
  generateAdminVouchers,
  type IssuedVoucherResult,
  type VoucherRecordView,
} from '../../api/superAdminApi';
import type { BillingCycle } from '../../api/subscriptionApi';
import type { ResponsiveViewMode } from '../../hooks/useResponsiveViewMode';
import { SuperAdminViewModeToggle } from './components/SuperAdminViewModeToggle';
import { VouchersCardsGrid } from './components/VouchersCardsGrid';

interface VouchersManagerTabProps {
  vouchers: VoucherRecordView[];
  viewMode: ResponsiveViewMode;
  onViewModeChange: (mode: ResponsiveViewMode) => void;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, isError?: boolean) => void;
}

export const VouchersManagerTab: React.FC<VouchersManagerTabProps> = ({
  vouchers,
  viewMode,
  onViewModeChange,
  onRefresh,
  onNotify,
}) => {
  const [planCode, setPlanCode] = useState<'starter' | 'pro' | 'enterprise'>('pro');
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('monthly');
  const [durationDays, setDurationDays] = useState('30');
  const [count, setCount] = useState('1');
  const [submitting, setSubmitting] = useState(false);

  const [freshVouchers, setFreshVouchers] = useState<IssuedVoucherResult[]>([]);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);

  const handleCopy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedCode(label);
      setTimeout(() => setCopiedCode(null), 2000);
    } catch {
      onNotify('تعذر النسخ التلقائي إلى الحافظة.', true);
    }
  };

  const handleGenerate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    const parsedDays = Number.parseInt(durationDays, 10);
    const parsedCount = Number.parseInt(count, 10);
    const res = await generateAdminVouchers({
      planCode,
      billingCycle,
      durationDays: Number.isFinite(parsedDays) && parsedDays > 0 ? parsedDays : undefined,
      count: Number.isFinite(parsedCount) && parsedCount > 0 ? Math.min(parsedCount, 20) : 1,
    });
    setSubmitting(false);

    if (!res.success || !res.data) {
      onNotify(res.error || 'تعذر توليد أكواد القسائم.', true);
      return;
    }
    setFreshVouchers(res.data);
    onNotify(`تم توليد ${res.data.length} قسيمة مشفرة بنجاح.`);
    await onRefresh();
  };

  return (
    <div className="space-y-5">
      <form onSubmit={handleGenerate} className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Ticket className="w-5 h-5 text-indigo-600 shrink-0" />
            <h3 className="font-black text-slate-800 text-base">توليد أكواد قسائم التفعيل المشفرة</h3>
          </div>
          <SuperAdminViewModeToggle viewMode={viewMode} onChange={onViewModeChange} />
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">الباقة</label>
            <select value={planCode} onChange={(e) => setPlanCode(e.target.value as 'starter' | 'pro' | 'enterprise')} className="w-full min-h-[38px] border border-slate-300 rounded-xl p-2 text-sm">
              <option value="starter">Starter</option>
              <option value="pro">Pro</option>
              <option value="enterprise">Enterprise</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">الدورة</label>
            <select value={billingCycle} onChange={(e) => setBillingCycle(e.target.value as BillingCycle)} className="w-full min-h-[38px] border border-slate-300 rounded-xl p-2 text-sm">
              <option value="monthly">شهري</option>
              <option value="quarterly">ربع سنوي</option>
              <option value="semiannual">نصف سنوي</option>
              <option value="yearly">سنوي</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">الأيام</label>
            <input type="number" min={1} max={3650} value={durationDays} onChange={(e) => setDurationDays(e.target.value)} className="w-full min-h-[38px] border border-slate-300 rounded-xl p-2 text-sm font-mono tabular-nums" />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-600 mb-1">العدد (1-20)</label>
            <input type="number" min={1} max={20} value={count} onChange={(e) => setCount(e.target.value)} className="w-full min-h-[38px] border border-slate-300 rounded-xl p-2 text-sm font-mono tabular-nums" />
          </div>
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={submitting}
            className="min-h-[38px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-sm font-bold shadow-sm cursor-pointer"
          >
            <PlusCircle className="w-4 h-4" />
            {submitting ? 'جارٍ التوليد...' : 'توليد قسائم جديدة'}
          </button>
        </div>
      </form>

      {freshVouchers.length > 0 && (
        <div className="bg-amber-50 border border-amber-300 rounded-2xl p-4 sm:p-5 space-y-3 shadow-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-amber-900 font-black text-sm">
              <AlertTriangle className="w-5 h-5 text-amber-600 shrink-0" />
              تنبيه أمني: تظهر الأكواد الكاملة الآن لمرة واحدة فقط ولن يمكن استرجاعها لاحقاً (يُحفظ الهاش فقط).
            </div>
            <button
              type="button"
              onClick={() => void handleCopy(freshVouchers.map((v) => v.code).join('\n'), 'ALL')}
              className="min-h-[36px] inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white text-xs font-bold cursor-pointer"
            >
              {copiedCode === 'ALL' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
              نسخ الكل
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
            {freshVouchers.map((v) => (
              <div key={v.id} className="bg-white border border-amber-200 rounded-xl px-3.5 py-2.5 flex items-center justify-between gap-2">
                <div className="min-w-0">
                  <div className="font-mono font-black text-slate-900 text-xs sm:text-sm tracking-wider break-all">{v.code}</div>
                  <div className="text-[11px] text-slate-500 uppercase tabular-nums">{v.planCode} • {v.durationDays} يوماً</div>
                </div>
                <button
                  type="button"
                  onClick={() => void handleCopy(v.code, v.id)}
                  className="min-h-[36px] inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-700 text-xs font-bold shrink-0 cursor-pointer"
                >
                  {copiedCode === v.id ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                  نسخ
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {viewMode === 'table' ? (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
          <table className="w-full text-start text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-600">
                <th className="py-3 px-4">البادئة المميزة</th>
                <th className="py-3 px-3">الباقة والمدة</th>
                <th className="py-3 px-3">الحالة</th>
                <th className="py-3 px-3">الشركة المستفيدة</th>
                <th className="py-3 px-4">تاريخ الإنشاء</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {vouchers.map((v) => (
                <tr key={v.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 font-mono font-bold text-slate-800">{v.codePrefix}••••</td>
                  <td className="py-3 px-3 text-slate-700 tabular-nums">
                    <span className="font-bold uppercase">{v.planCode}</span> ({v.durationDays} يوم)
                  </td>
                  <td className="py-3 px-3">
                    {v.isRedeemed ? (
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-slate-100 text-slate-700 border border-slate-300">مستخدمة</span>
                    ) : (
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200">متاحة للتفعيل</span>
                    )}
                  </td>
                  <td className="py-3 px-3 text-xs text-slate-600">
                    {v.redeemedTenantName ? `${v.redeemedTenantName} (${v.redeemedTenantSlug})` : '—'}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-500 font-mono tabular-nums">
                    {new Date(v.createdAt).toLocaleDateString('ar-LY')}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <VouchersCardsGrid vouchers={vouchers} />
      )}
    </div>
  );
};
