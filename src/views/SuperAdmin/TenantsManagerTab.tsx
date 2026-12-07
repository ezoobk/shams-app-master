import React, { useState } from 'react';
import { ArrowUpCircle, Ban, Blocks, Building2, Cpu, PlayCircle, Search, Users } from 'lucide-react';
import {
  updateAdminTenantFeatures,
  updateAdminTenantPlan,
  updateAdminTenantStatus,
  type AdminTenantSummary,
} from '../../api/superAdminApi';
import type { BillingCycle } from '../../api/subscriptionApi';
import type { ResponsiveViewMode } from '../../hooks/useResponsiveViewMode';
import { SuperAdminViewModeToggle } from './components/SuperAdminViewModeToggle';
import { TenantsCardsGrid } from './components/TenantsCardsGrid';
import { TenantsActionModals } from './components/TenantsActionModals';
import { TenantFeaturesModal } from './components/TenantFeaturesModal';
import type { FeatureKey } from '../../config/featureMap';
import { TENANT_STATUS_BADGE } from './constants';

interface TenantsManagerTabProps {
  tenants: AdminTenantSummary[];
  currentTenantId: string | null;
  viewMode: ResponsiveViewMode;
  onViewModeChange: (mode: ResponsiveViewMode) => void;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, isError?: boolean) => void;
}

export const TenantsManagerTab: React.FC<TenantsManagerTabProps> = ({
  tenants,
  currentTenantId,
  viewMode,
  onViewModeChange,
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
  const [featuresTarget, setFeaturesTarget] = useState<AdminTenantSummary | null>(null);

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

  const handleSaveFeatures = async (payload: { add: FeatureKey[]; remove: FeatureKey[]; reason?: string }) => {
    if (!featuresTarget) return;
    setBusyId(featuresTarget.id);
    const res = await updateAdminTenantFeatures(featuresTarget.id, payload);
    setBusyId(null);
    if (!res.success) {
      onNotify(res.error || 'تعذر تحديث وحدات الشركة.', true);
      return;
    }
    onNotify(`تم تحديث الوحدات المفعّلة لشركة "${featuresTarget.name}".`);
    setFeaturesTarget(null);
    await onRefresh();
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center justify-between gap-3 bg-white p-3.5 sm:p-4 rounded-2xl border border-slate-200 shadow-sm">
        <div className="relative flex-1 min-w-0">
          <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="بحث باسم الشركة أو المعرّف (slug)..."
            className="w-full min-h-[38px] ps-9 pe-3 py-2 text-sm border border-slate-200 rounded-xl focus:ring-2 focus:ring-blue-500 outline-none"
          />
        </div>
        <div className="flex items-center justify-between sm:justify-end gap-2.5 flex-wrap">
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="min-h-[38px] px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white font-medium text-slate-700 flex-1 sm:flex-initial"
          >
            <option value="all">كل الحالات ({tenants.length})</option>
            <option value="active">نشطة</option>
            <option value="trial">فترة تجريبية</option>
            <option value="past_due">منتهية السداد</option>
            <option value="suspended">مجمّدة</option>
            <option value="cancelled">ملغاة</option>
          </select>
          <SuperAdminViewModeToggle viewMode={viewMode} onChange={onViewModeChange} />
        </div>
      </div>

      {viewMode === 'table' ? (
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
                const badge = TENANT_STATUS_BADGE[t.status] || TENANT_STATUS_BADGE.trial;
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
                      {((t.featureOverrides?.add.length ?? 0) > 0 || (t.featureOverrides?.remove.length ?? 0) > 0) && (
                        <div className="text-[10px] text-violet-700 font-bold mt-0.5">
                          +{t.featureOverrides.add.length} / −{t.featureOverrides.remove.length} وحدات مخصّصة
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3">
                      <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-bold border ${badge.cls}`}>
                        {badge.label}
                      </span>
                      {t.pendingReceiptsCount > 0 && (
                        <div className="text-[11px] text-amber-700 font-bold mt-1 tabular-nums">
                          {t.pendingReceiptsCount} إيصال معلق
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap text-xs font-bold text-slate-700 tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Users className="w-3.5 h-3.5 text-slate-400" />
                        {t.activeUsersCount} / {t.maxUsers === null ? '∞' : t.maxUsers}
                      </span>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap text-xs text-slate-600 tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Cpu className="w-3.5 h-3.5 text-slate-400" />
                        {t.connectedAgentsCount}/{t.agentsCount}
                      </span>
                    </td>
                    <td className="py-3 px-3 text-xs text-slate-600 whitespace-nowrap tabular-nums">
                      {expiry ? new Date(expiry).toLocaleDateString('ar-LY') : 'مفتوح'}
                    </td>
                    <td className="py-3 px-4">
                      <div className="flex items-center justify-center gap-2">
                        <button
                          type="button"
                          disabled={busyId === t.id}
                          onClick={() => openPlanModal(t)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-bold cursor-pointer"
                        >
                          <ArrowUpCircle className="w-3.5 h-3.5" />
                          الباقة
                        </button>
                        <button
                          type="button"
                          disabled={busyId === t.id}
                          onClick={() => setFeaturesTarget(t)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-violet-50 hover:bg-violet-100 text-violet-700 text-xs font-bold cursor-pointer"
                        >
                          <Blocks className="w-3.5 h-3.5" />
                          الوحدات
                        </button>
                        {t.status === 'suspended' || t.status === 'cancelled' ? (
                          <button
                            type="button"
                            disabled={busyId === t.id}
                            onClick={() => void handleActivate(t)}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 text-xs font-bold cursor-pointer"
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
                                : 'bg-red-50 hover:bg-red-100 text-red-700 cursor-pointer'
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
      ) : (
        <TenantsCardsGrid
          tenants={filtered}
          currentTenantId={currentTenantId}
          busyId={busyId}
          onOpenPlanModal={openPlanModal}
          onOpenFeaturesModal={setFeaturesTarget}
          onActivate={(t) => void handleActivate(t)}
          onOpenFreezeModal={(t) => {
            setFreezeTarget(t);
            setFreezeReason('');
          }}
        />
      )}

      <TenantsActionModals
        freezeTarget={freezeTarget}
        freezeReason={freezeReason}
        onFreezeReasonChange={setFreezeReason}
        onCloseFreeze={() => setFreezeTarget(null)}
        onConfirmFreeze={(e) => void handleConfirmFreeze(e)}
        planTarget={planTarget}
        nextPlan={nextPlan}
        onNextPlanChange={setNextPlan}
        nextCycle={nextCycle}
        onNextCycleChange={setNextCycle}
        openEnded={openEnded}
        onOpenEndedChange={setOpenEnded}
        customDays={customDays}
        onCustomDaysChange={setCustomDays}
        planReason={planReason}
        onPlanReasonChange={setPlanReason}
        onClosePlan={() => setPlanTarget(null)}
        onSavePlan={(e) => void handleSavePlan(e)}
        busyId={busyId}
      />

      {featuresTarget && (
        <TenantFeaturesModal
          key={featuresTarget.id}
          tenant={featuresTarget}
          busy={busyId === featuresTarget.id}
          onClose={() => setFeaturesTarget(null)}
          onSave={(payload) => void handleSaveFeatures(payload)}
        />
      )}
    </div>
  );
};
