import React, { useEffect } from 'react';
import type { AdminTenantSummary } from '../../../api/superAdminApi';
import type { BillingCycle } from '../../../api/subscriptionApi';

interface TenantsActionModalsProps {
  freezeTarget: AdminTenantSummary | null;
  freezeReason: string;
  onFreezeReasonChange: (val: string) => void;
  onCloseFreeze: () => void;
  onConfirmFreeze: (e: React.FormEvent) => void;
  planTarget: AdminTenantSummary | null;
  nextPlan: 'starter' | 'pro' | 'enterprise';
  onNextPlanChange: (val: 'starter' | 'pro' | 'enterprise') => void;
  nextCycle: BillingCycle;
  onNextCycleChange: (val: BillingCycle) => void;
  openEnded: boolean;
  onOpenEndedChange: (val: boolean) => void;
  customDays: string;
  onCustomDaysChange: (val: string) => void;
  planReason: string;
  onPlanReasonChange: (val: string) => void;
  onClosePlan: () => void;
  onSavePlan: (e: React.FormEvent) => void;
  busyId: string | null;
}

/** Tenant freeze and plan upgrade modals bounded to max-h-[90dvh] with Escape close support. */
export const TenantsActionModals: React.FC<TenantsActionModalsProps> = ({
  freezeTarget,
  freezeReason,
  onFreezeReasonChange,
  onCloseFreeze,
  onConfirmFreeze,
  planTarget,
  nextPlan,
  onNextPlanChange,
  nextCycle,
  onNextCycleChange,
  openEnded,
  onOpenEndedChange,
  customDays,
  onCustomDaysChange,
  planReason,
  onPlanReasonChange,
  onClosePlan,
  onSavePlan,
  busyId,
}) => {
  useEffect(() => {
    if (!freezeTarget && !planTarget) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (freezeTarget) onCloseFreeze();
        else if (planTarget) onClosePlan();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [freezeTarget, planTarget, onCloseFreeze, onClosePlan]);

  return (
    <>
      {freezeTarget && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-3 sm:p-4">
          <form
            onSubmit={onConfirmFreeze}
            className="bg-white rounded-2xl max-w-md w-full max-h-[90dvh] overflow-y-auto p-5 sm:p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-lg font-black text-red-700">تجميد شركة: {freezeTarget.name}</h3>
            <p className="text-xs text-slate-600">
              سيُمنع موظفو الشركة من الدخول والتعديل وتُسجل العملية في سجل تدقيق المنصة.
            </p>
            <textarea
              required
              minLength={3}
              value={freezeReason}
              onChange={(e) => onFreezeReasonChange(e.target.value)}
              placeholder="اكتب سبب التجميد بوضوح..."
              rows={3}
              className="w-full border border-slate-300 rounded-xl p-3 text-sm focus:ring-2 focus:ring-red-500 outline-none"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={onCloseFreeze}
                className="min-h-[38px] px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-sm font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={busyId === freezeTarget.id}
                className="min-h-[38px] px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-bold cursor-pointer"
              >
                تأكيد التجميد
              </button>
            </div>
          </form>
        </div>
      )}

      {planTarget && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-3 sm:p-4">
          <form
            onSubmit={onSavePlan}
            className="bg-white rounded-2xl max-w-md w-full max-h-[90dvh] overflow-y-auto p-5 sm:p-6 space-y-4 shadow-xl"
          >
            <h3 className="text-lg font-black text-slate-800">ترقية / تعديل باقة: {planTarget.name}</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">الباقة المستهدفة</label>
                <select
                  value={nextPlan}
                  onChange={(e) => onNextPlanChange(e.target.value as 'starter' | 'pro' | 'enterprise')}
                  className="w-full min-h-[38px] border border-slate-300 rounded-xl p-2 text-sm"
                >
                  <option value="starter">Starter (3 مستخدمين)</option>
                  <option value="pro">Pro (10 مستخدمين)</option>
                  <option value="enterprise">Enterprise (غير محدود)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">دورة الفوترة</label>
                <select
                  value={nextCycle}
                  onChange={(e) => onNextCycleChange(e.target.value as BillingCycle)}
                  className="w-full min-h-[38px] border border-slate-300 rounded-xl p-2 text-sm"
                >
                  <option value="monthly">شهري</option>
                  <option value="quarterly">ربع سنوي</option>
                  <option value="semiannual">نصف سنوي</option>
                  <option value="yearly">سنوي</option>
                </select>
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm font-bold text-slate-700 cursor-pointer">
              <input type="checkbox" checked={openEnded} onChange={(e) => onOpenEndedChange(e.target.checked)} />
              اشتراك مفتوح المدة (بدون تاريخ انتهاء)
            </label>
            {!openEnded && (
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">مدة التفعيل (بالأيام)</label>
                <input
                  type="number"
                  min={1}
                  max={3650}
                  value={customDays}
                  onChange={(e) => onCustomDaysChange(e.target.value)}
                  className="w-full min-h-[38px] border border-slate-300 rounded-xl p-2 text-sm font-mono tabular-nums"
                />
              </div>
            )}
            <input
              type="text"
              value={planReason}
              onChange={(e) => onPlanReasonChange(e.target.value)}
              placeholder="ملاحظة إدارية لتعديل الباقة (اختياري)"
              className="w-full min-h-[38px] border border-slate-300 rounded-xl p-2.5 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={onClosePlan}
                className="min-h-[38px] px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-sm font-bold cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={busyId === planTarget.id}
                className="min-h-[38px] px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold cursor-pointer"
              >
                حفظ التغييرات
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
};
