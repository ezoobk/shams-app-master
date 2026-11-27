import React, { useState } from 'react';
import { Building2, Search, Ban, PlayCircle, ArrowUpCircle, Users, Cpu } from 'lucide-react';
import {
  updateAdminTenantPlan,
  updateAdminTenantStatus,
  type AdminTenantSummary,
  type TenantStatusType,
} from '../../api/superAdminApi';
import type { BillingCycle } from '../../api/subscriptionApi';

interface TenantsManagerTabProps {
  tenants: AdminTenantSummary[];
  currentTenantId: string | null;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, isError?: boolean) => void;
}

const STATUS_BADGE: Record<TenantStatusType, { label: string; cls: string }> = {
  active: { label: 'نشطة', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  trial: { label: 'فترة تجريبية', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
  past_due: { label: 'منتهية السداد', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  suspended: { label: 'مجمّدة', cls: 'bg-red-50 text-red-700 border-red-200' },
  cancelled: { label: 'ملغاة', cls: 'bg-slate-100 text-slate-600 border-slate-300' },
};

export const TenantsManagerTab: React.FC<TenantsManagerTabProps> = ({
  tenants,
  currentTenantId,
  onRefresh,
  onNotify,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  const [freezeTarget, setFreezeTarget] = useState<AdminTenantSummary | null>(null);
  const [freezeReason, setFreezeReason] = useState('');

  const [planTarget, setPlanTarget] = useState<AdminTenantSummary | null>(null);
  const [nextPlan, setNextPlan] = useState<'starter' | 'pro' | 'enterprise'>('pro');
  const [nextCycle, setNextCycle] = useState<BillingCycle>('monthly');
  const [openEnded, setOpenEnded] = useState(false);
  const [customDays, setCustomDays] = useState('30');
  const [planReason, setPlanReason] = useState('');

  const filtered = tenants.filter((t) => {
    if (statusFilter !== 'all' && t.status !== statusFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return t.name.toLowerCase().includes(q) || t.slug.toLowerCase().includes(q);
  });

  const handleActivate = async (tenant: AdminTenantSummary) => {
    setBusyId(tenant.id);
    const res = await updateAdminTenantStatus(tenant.id, { status: 'active', reason: 'إعادة تفعيل من لوحة الإدارة العليا' });
    setBusyId(null);
    if (!res.success) {
      onNotify(res.error || 'تعذر تفعيل الشركة.', true);
      return;
    }
    onNotify(`تم تفعيل شركة "${tenant.name}" بنجاح.`);
    await onRefresh();
  };

  const handleConfirmFreeze = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!freezeTarget) return;
    setBusyId(freezeTarget.id);
    const res = await updateAdminTenantStatus(freezeTarget.id, {
      status: 'suspended',
      reason: freezeReason.trim(),
    });
    setBusyId(null);
    if (!res.success) {
      onNotify(res.error || 'تعذر تجميد الشركة.', true);
      return;
    }
    onNotify(`تم تجميد حساب شركة "${freezeTarget.name}".`);
    setFreezeTarget(null);
    setFreezeReason('');
    await onRefresh();
  };

  const openPlanModal = (tenant: AdminTenantSummary) => {
    setPlanTarget(tenant);
    setNextPlan((tenant.planCode === 'starter' || tenant.planCode === 'pro' || tenant.planCode === 'enterprise') ? tenant.planCode : 'pro');
    setNextCycle('monthly');
    setOpenEnded(false);
    setCustomDays('30');
    setPlanReason('');
  };

  const handleSavePlan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!planTarget) return;
    const parsedDays = Number.parseInt(customDays, 10);
    setBusyId(planTarget.id);
    const res = await updateAdminTenantPlan(planTarget.id, {
      planCode: nextPlan,
      billingCycle: nextCycle,
      durationDays: openEnded ? null : Number.isFinite(parsedDays) && parsedDays > 0 ? parsedDays : 30,
      reason: planReason.trim() || undefined,
    });
    setBusyId(null);
    if (!res.success) {
      onNotify(res.error || 'تعذر تحديث باقة الشركة.', true);
      return;
    }
    onNotify(`تم تحديث باقة "${planTarget.name}" إلى ${nextPlan.toUpperCase()} بنجاح.`);
    setPlanTarget(null);
    await onRefresh();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 bg-white p-4 rounded-2xl border border-slate-200 shadow-sm">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث باسم الشركة أو المعرّف (slug)..."
            className="w-full ps-9 pe-3 py-2 text-sm border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white font-medium text-slate-700"
        >
          <option value="all">كل الحالات ({tenants.length})</option>
          <option value="active">نشطة</option>
          <option value="trial">فترة تجريبية</option>
          <option value="past_due">منتهية السداد</option>
          <option value="suspended">مجمّدة</option>
          <option value="cancelled">ملغاة</option>
        </select>
      </div>

      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
        <table className="w-full text-start text-sm">
          <thead>
            <tr className="border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-600">
              <th className="py-3 px-4">الشركة / المعرّف</th>
              <th className="py-3 px-3">الباقة</th>
              <th className="py-3 px-3">الحالة</th>
              <th className="py-3 px-3">المقاعد</th>
              <th className="py-3 px-3">الوكلاء</th>
              <th className="py-3 px-3">نهاية الفترة</th>
              <th className="py-3 px-4 text-center">إجراءات المنصة</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {filtered.map((t) => {
              const badge = STATUS_BADGE[t.status] || STATUS_BADGE.trial;
              const isSelfPlatform = Boolean(
                currentTenantId && t.id.toLowerCase() === currentTenantId.toLowerCase()
              );
              const expiry = t.status === 'trial' ? t.trialEndsAt : t.currentPeriodEnd;
              return (
                <tr key={t.id} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2 font-bold text-slate-800">
                      <Building2 className="w-4 h-4 text-slate-400" />
                      <span>{t.name}</span>
                      {isSelfPlatform && (
                        <span className="text-[10px] bg-indigo-50 text-indigo-700 border border-indigo-200 px-2 py-0.5 rounded-full">
                          شركة المنصة
                        </span>
                      )}
                    </div>
                    <div className="text-xs text-slate-500 font-mono mt-0.5">{t.slug}</div>
                  </td>
                  <td className="py-3 px-3">
                    <div className="font-bold uppercase text-slate-800">{t.planCode}</div>
                    <div className="text-[11px] text-slate-500">{t.planNameAr}</div>
                  </td>
                  <td className="py-3 px-3">
                    <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-bold border ${badge.cls}`}>
                      {badge.label}
                    </span>
                    {t.pendingReceiptsCount > 0 && (
                      <div className="text-[11px] text-amber-700 font-bold mt-1">
                        {t.pendingReceiptsCount} إيصال معلق
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap text-xs font-bold text-slate-700">
                    <span className="inline-flex items-center gap-1">
                      <Users className="w-3.5 h-3.5 text-slate-400" />
                      {t.activeUsersCount} / {t.maxUsers === null ? '∞' : t.maxUsers}
                    </span>
                  </td>
                  <td className="py-3 px-3 whitespace-nowrap text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1">
                      <Cpu className="w-3.5 h-3.5 text-slate-400" />
                      {t.connectedAgentsCount}/{t.agentsCount}
                    </span>
                  </td>
                  <td className="py-3 px-3 text-xs text-slate-600 whitespace-nowrap">
                    {expiry ? new Date(expiry).toLocaleDateString('ar-LY') : 'مفتوح'}
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center justify-center gap-2">
                      <button
                        type="button"
                        disabled={busyId === t.id}
                        onClick={() => openPlanModal(t)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-bold"
                      >
                        <ArrowUpCircle className="w-3.5 h-3.5" />
                        الباقة
                      </button>
                      {t.status === 'suspended' || t.status === 'cancelled' ? (
                        <button
                          type="button"
                          disabled={busyId === t.id}
                          onClick={() => void handleActivate(t)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-bold"
                        >
                          <PlayCircle className="w-3.5 h-3.5" />
                          تفعيل
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={busyId === t.id || isSelfPlatform}
                          title={isSelfPlatform ? 'محمي: لا يمكن تجميد شركة مدير المنصة' : 'تجميد حساب الشركة'}
                          onClick={() => {
                            setFreezeTarget(t);
                            setFreezeReason('');
                          }}
                          className={`inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-xs font-bold ${
                            isSelfPlatform
                              ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                              : 'bg-red-50 hover:bg-red-100 text-red-700'
                          }`}
                        >
                          <Ban className="w-3.5 h-3.5" />
                          تجميد
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {freezeTarget && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form onSubmit={handleConfirmFreeze} className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <h3 className="text-lg font-black text-red-700">تجميد شركة: {freezeTarget.name}</h3>
            <p className="text-xs text-slate-600">سيُمنع موظفو الشركة من الدخول والتعديل وتُسجل العملية في سجل تدقيق المنصة.</p>
            <textarea
              required
              minLength={3}
              value={freezeReason}
              onChange={(e) => setFreezeReason(e.target.value)}
              placeholder="اكتب سبب التجميد بوضوح..."
              rows={3}
              className="w-full border border-slate-300 rounded-xl p-3 text-sm focus:ring-2 focus:ring-red-500 outline-none"
            />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setFreezeTarget(null)} className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-sm font-bold">إلغاء</button>
              <button type="submit" disabled={busyId === freezeTarget.id} className="px-4 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white text-sm font-bold">تأكيد التجميد</button>
            </div>
          </form>
        </div>
      )}

      {planTarget && (
        <div className="fixed inset-0 bg-black/50 z-50 flex items-center justify-center p-4">
          <form onSubmit={handleSavePlan} className="bg-white rounded-2xl max-w-md w-full p-6 space-y-4 shadow-xl">
            <h3 className="text-lg font-black text-slate-800">ترقية / تعديل باقة: {planTarget.name}</h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">الباقة المستهدفة</label>
                <select value={nextPlan} onChange={(e) => setNextPlan(e.target.value as 'starter' | 'pro' | 'enterprise')} className="w-full border border-slate-300 rounded-xl p-2 text-sm">
                  <option value="starter">Starter (3 مستخدمين)</option>
                  <option value="pro">Pro (10 مستخدمين)</option>
                  <option value="enterprise">Enterprise (غير محدود)</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">دورة الفوترة</label>
                <select value={nextCycle} onChange={(e) => setNextCycle(e.target.value as BillingCycle)} className="w-full border border-slate-300 rounded-xl p-2 text-sm">
                  <option value="monthly">شهري</option>
                  <option value="quarterly">ربع سنوي</option>
                  <option value="yearly">سنوي</option>
                </select>
              </div>
            </div>
            <label className="flex items-center gap-2 text-sm font-bold text-slate-700">
              <input type="checkbox" checked={openEnded} onChange={(e) => setOpenEnded(e.target.checked)} />
              اشتراك مفتوح المدة (بدون تاريخ انتهاء)
            </label>
            {!openEnded && (
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">مدة التفعيل (بالأيام)</label>
                <input type="number" min={1} max={3650} value={customDays} onChange={(e) => setCustomDays(e.target.value)} className="w-full border border-slate-300 rounded-xl p-2 text-sm" />
              </div>
            )}
            <input type="text" value={planReason} onChange={(e) => setPlanReason(e.target.value)} placeholder="ملاحظة إدارية لتعديل الباقة (اختياري)" className="w-full border border-slate-300 rounded-xl p-2.5 text-sm" />
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setPlanTarget(null)} className="px-4 py-2 rounded-xl bg-slate-100 text-slate-700 text-sm font-bold">إلغاء</button>
              <button type="submit" disabled={busyId === planTarget.id} className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-bold">حفظ التغييرات</button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
