import React, { useState } from 'react';
import { Pagination } from '../../components/ui/Pagination';
import { pageSlice } from '../../components/ui/pageWindow';
import { Building2, Cpu, Search, Users } from 'lucide-react';
import {
  updateAdminTenantFeatures,
  type TenantFeaturesPayload,
  updateAdminTenantPlan,
  updateAdminTenantStatus,
  type AdminPlanView,
  type AdminTenantSummary,
} from '../../api/superAdminApi';
import type { BillingCycle } from '../../api/subscriptionApi';
import type { ResponsiveViewMode } from '../../hooks/useResponsiveViewMode';
import { SuperAdminViewModeToggle } from './components/SuperAdminViewModeToggle';
import { TenantActionButtons, TenantsCardsGrid, TenantStatusBadge } from './components/TenantsCardsGrid';
import { isPlatformTenant } from './constants';
import { Badge } from '../../components/ui/Badge';
import { Card } from '../../components/ui/Card';
import { Input, Select } from '../../components/ui/Field';
import { TenantsActionModals } from './components/TenantsActionModals';
import { TenantPricingModal } from './components/TenantPricingModal';
import { TenantFeaturesModal } from './components/TenantFeaturesModal';

interface TenantsManagerTabProps {
  tenants: AdminTenantSummary[];
  plans: AdminPlanView[];
  currentTenantId: string | null;
  viewMode: ResponsiveViewMode;
  onViewModeChange: (mode: ResponsiveViewMode) => void;
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, isError?: boolean) => void;
  /** Search text to start with (e.g. a company opened from «مستخدمو المنصة»). */
  initialSearch?: string;
}

export const TenantsManagerTab: React.FC<TenantsManagerTabProps> = ({
  tenants,
  plans,
  currentTenantId,
  viewMode,
  onViewModeChange,
  onRefresh,
  onNotify,
  initialSearch = '',
}) => {
  const [search, setSearch] = useState(initialSearch);
  const [statusFilter, setStatusFilter] = useState<string>('all');
  const [busyId, setBusyId] = useState<string | null>(null);

  const [freezeTarget, setFreezeTarget] = useState<AdminTenantSummary | null>(null);
  const [freezeReason, setFreezeReason] = useState('');

  const [planTarget, setPlanTarget] = useState<AdminTenantSummary | null>(null);
  const [nextPlan, setNextPlan] = useState<string>('pro');
  const [nextCycle, setNextCycle] = useState<BillingCycle>('monthly');
  const [openEnded, setOpenEnded] = useState(false);
  const [customDays, setCustomDays] = useState('30');
  const [planReason, setPlanReason] = useState('');
  const [featuresTarget, setFeaturesTarget] = useState<AdminTenantSummary | null>(null);
  const [pricingTarget, setPricingTarget] = useState<AdminTenantSummary | null>(null);

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(20);

  const matching = tenants.filter((t) => {
    if (statusFilter !== 'all' && t.status !== statusFilter) return false;
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return t.name.toLowerCase().includes(q) || t.slug.toLowerCase().includes(q) || (t.contactPhone ?? '').includes(q);
  });
  const paged = pageSlice(matching, page, pageSize);
  const filtered = paged.pageItems;

  const handleActivate = async (tenant: AdminTenantSummary) => {
    setBusyId(tenant.id);
    const res = await updateAdminTenantStatus(tenant.id, {
      status: 'active',
      reason: 'إعادة تفعيل من لوحة الإدارة العليا',
    });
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
    setNextPlan(tenant.planCode || 'pro');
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

  const handleSaveFeatures = async (payload: TenantFeaturesPayload) => {
    if (!featuresTarget) return;
    setBusyId(featuresTarget.id);
    const res = await updateAdminTenantFeatures(featuresTarget.id, payload);
    setBusyId(null);
    if (!res.success) {
      onNotify(res.error || 'تعذر تحديث وحدات الشركة.', true);
      return;
    }
    onNotify(`تم تحديث نشاط ووحدات شركة "${featuresTarget.name}".`);
    setFeaturesTarget(null);
    await onRefresh();
  };

  const tenantActions = {
    currentTenantId,
    busyId,
    onOpenPlanModal: openPlanModal,
    onOpenFeaturesModal: setFeaturesTarget,
    onOpenPricingModal: setPricingTarget,
    onActivate: (t: AdminTenantSummary) => void handleActivate(t),
    onOpenFreezeModal: (t: AdminTenantSummary) => {
      setFreezeTarget(t);
      setFreezeReason('');
    },
  };

  return (
    <div className="space-y-4">
      <Card className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center justify-between gap-3">
        <div className="relative flex-1 min-w-0">
          <Search
            className="w-4 h-4 text-ink-muted absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <Input
            type="search"
            aria-label="بحث في الشركات"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            placeholder="بحث باسم الشركة أو المعرّف (slug)..."
            className="ps-9"
          />
        </div>
        <div className="flex items-center justify-between sm:justify-end gap-2.5 flex-wrap">
          <Select
            aria-label="تصفية حسب الحالة"
            value={statusFilter}
            onChange={(e) => {
              setStatusFilter(e.target.value);
              setPage(1);
            }}
            className="flex-1 sm:flex-initial sm:w-44"
          >
            <option value="all">كل الحالات ({tenants.length})</option>
            <option value="active">نشطة</option>
            <option value="trial">فترة تجريبية</option>
            <option value="past_due">منتهية السداد</option>
            <option value="suspended">مجمّدة</option>
            <option value="cancelled">ملغاة</option>
          </Select>
          <SuperAdminViewModeToggle viewMode={viewMode} onChange={onViewModeChange} />
        </div>
      </Card>

      {viewMode === 'table' ? (
        <Card flush>
          <div className="relative overflow-x-auto">
            <table className="w-full text-start text-sm min-w-[64rem]">
              <thead>
                <tr className="border-b border-border-subtle bg-surface-muted text-xs text-ink-muted">
                  <th className="py-3 px-4 text-start">الشركة / المعرّف</th>
                  <th className="py-3 px-3 text-start">الباقة</th>
                  <th className="py-3 px-3 text-start">الحالة</th>
                  <th className="py-3 px-3 text-start">المقاعد</th>
                  <th className="py-3 px-3 text-start">الوكلاء</th>
                  <th className="py-3 px-3 text-start">نهاية الفترة</th>
                  <th className="py-3 px-4 text-center">إجراءات المنصة</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {filtered.length === 0 && (
                  <tr>
                    <td colSpan={7} className="py-10 text-center text-ink-muted text-sm">
                      لا توجد شركات مطابقة للبحث أو التصفية.
                    </td>
                  </tr>
                )}
                {filtered.map((t) => {
                  const expiry = t.status === 'trial' ? t.trialEndsAt : t.currentPeriodEnd;
                  return (
                    <tr key={t.id} className="hover:bg-surface-muted/50">
                      <td className="py-3 px-4">
                        <p className="flex items-center gap-2 font-bold text-ink">
                          <Building2 className="w-4 h-4 text-ink-muted" aria-hidden="true" />
                          <span>{t.name}</span>
                          {isPlatformTenant(t, currentTenantId) && <Badge tone="brand">شركة المنصة</Badge>}
                        </p>
                        <p className="text-xs text-ink-muted font-mono mt-0.5">
                          <bdi>{t.slug}</bdi>
                        </p>
                        {t.contactPhone && (
                          <a href={`tel:${t.contactPhone}`} dir="ltr" className="text-xs font-mono text-brand-ink hover:underline">
                            {t.contactPhone}
                          </a>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <p className="font-bold uppercase text-ink">{t.planCode}</p>
                        <p className="text-xs text-ink-muted">{t.planNameAr}</p>
                        {((t.featureOverrides?.add.length ?? 0) > 0 ||
                          (t.featureOverrides?.remove.length ?? 0) > 0) && (
                          <p className="text-xs text-brand-ink font-bold mt-0.5">
                            +{t.featureOverrides.add.length} / −{t.featureOverrides.remove.length} وحدات مخصّصة
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <TenantStatusBadge tenant={t} />
                        {t.pendingReceiptsCount > 0 && (
                          <p className="text-xs text-warning-ink font-bold mt-1 tabular-nums">
                            {t.pendingReceiptsCount} إيصال معلق
                          </p>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-xs font-bold text-ink tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <Users className="w-3.5 h-3.5 text-ink-muted" aria-hidden="true" />
                          {t.activeUsersCount} / {t.maxUsers === null ? '∞' : t.maxUsers}
                        </span>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-xs text-ink-muted tabular-nums">
                        <span className="inline-flex items-center gap-1">
                          <Cpu className="w-3.5 h-3.5" aria-hidden="true" />
                          {t.connectedAgentsCount}/{t.agentsCount}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-xs text-ink-muted whitespace-nowrap tabular-nums">
                        {expiry ? new Date(expiry).toLocaleDateString('ar-LY') : 'مفتوح'}
                      </td>
                      <td className="py-3 px-4">
                        <TenantActionButtons tenant={t} {...tenantActions} className="justify-center flex-nowrap" />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <TenantsCardsGrid tenants={filtered} {...tenantActions} />
      )}

      {matching.length > 0 && (
        <div className="flex flex-col items-center justify-between gap-3 sm:flex-row">
          <p className="text-sm text-ink-muted tabular-nums" role="status">
            {paged.from}–{paged.to} من {matching.length} شركة
          </p>
          <Pagination currentPage={paged.page} totalPages={paged.totalPages} onPageChange={setPage} />
          <Select
            aria-label="عدد الشركات في الصفحة"
            value={String(pageSize)}
            onChange={(e) => {
              setPageSize(Number(e.target.value));
              setPage(1);
            }}
            className="sm:w-36"
          >
            {[10, 20, 50].map((n) => (
              <option key={n} value={n}>
                {n} في الصفحة
              </option>
            ))}
          </Select>
        </div>
      )}

      <TenantsActionModals
        freezeTarget={freezeTarget}
        freezeReason={freezeReason}
        onFreezeReasonChange={setFreezeReason}
        onCloseFreeze={() => setFreezeTarget(null)}
        onConfirmFreeze={(e) => void handleConfirmFreeze(e)}
        planTarget={planTarget}
        plans={plans}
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

      {pricingTarget && (
        <TenantPricingModal
          key={pricingTarget.id}
          tenant={pricingTarget}
          plan={plans.find((p) => p.code === pricingTarget.planCode) ?? null}
          onClose={() => setPricingTarget(null)}
          onSaved={async () => {
            onNotify(`حُفظ سعر شركة "${pricingTarget.name}".`);
            setPricingTarget(null);
            await onRefresh();
          }}
        />
      )}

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
