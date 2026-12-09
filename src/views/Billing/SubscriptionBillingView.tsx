import React, { useCallback, useEffect, useState } from 'react';
import { Crown, Users, CalendarClock, Check, ShieldCheck } from 'lucide-react';
import { useSubscription } from '../../context/SubscriptionContext';
import { useResponsiveViewMode } from '../../hooks/useResponsiveViewMode';
import {
  fetchPaymentMethodsCatalog,
  fetchSubscriptionInvoices,
  fetchTenantReceipts,
  type BankAccountInfo,
  type BillingCycle,
  type PaymentProviderDescriptor,
  type PaymentReceiptView,
  type SubscriptionInvoiceView,
} from '../../api/subscriptionApi';
import { PaymentMethodsPanel } from './PaymentMethodsPanel';
import { ReceiptsHistoryCard } from './ReceiptsHistoryCard';
import { SubscriptionInvoicesCard } from './SubscriptionInvoicesCard';
import { BILLING_CYCLES, BILLING_CYCLE_DAYS, BILLING_CYCLE_LABELS_AR, cycleSavingsPercent, priceForCycle } from '../../config/billingCycles';
import { ResourceUsageCard } from './ResourceUsageCard';
import { formatStorageMb } from './formatStorage';
import { Badge } from '../../components/ui/Badge';
import { PageContainer } from '../../components/ui/PageContainer';
import { PageHeader } from '../../components/ui/PageHeader';

const FEATURE_LABELS: Record<string, string> = {
  core: 'الفواتير والتقديرات وأوامر العمل',
  reports: 'التقارير والتحليلات المالية',
  hr: 'الموارد البشرية والرواتب والانصراف',
  zkteco: 'ربط أجهزة البصمة ZKTeco',
  shipping: 'إدارة أوامر النقل والشحن',
  priority_support: 'دعم فني مخصص وأولوية',
  executive_reports: 'تقارير تنفيذية متقدمة',
};

const CYCLE_OPTIONS: Array<{ id: BillingCycle; label: string }> = BILLING_CYCLES.map((id) => ({
  id,
  label: `${BILLING_CYCLE_LABELS_AR[id]} (${BILLING_CYCLE_DAYS[id]} يوم)`,
}));

export const SubscriptionBillingView: React.FC = () => {
  const { subscription, plans, isReadOnly, refreshSubscription } = useSubscription();
  const [viewMode, setViewMode] = useResponsiveViewMode('billing_viewMode', 'table');

  const [selectedPlanCode, setSelectedPlanCode] = useState<string>('pro');
  const [billingCycle, setBillingCycle] = useState<BillingCycle>('monthly');
  const [bankAccounts, setBankAccounts] = useState<BankAccountInfo[]>([]);
  const [providers, setProviders] = useState<PaymentProviderDescriptor[]>([]);
  const [receipts, setReceipts] = useState<PaymentReceiptView[]>([]);
  const [invoices, setInvoices] = useState<SubscriptionInvoiceView[]>([]);
  const [loadingBilling, setLoadingBilling] = useState(true);

  const loadBillingData = useCallback(async () => {
    setLoadingBilling(true);
    const [methodsRes, receiptsRes, invoicesRes] = await Promise.all([
      fetchPaymentMethodsCatalog(),
      fetchTenantReceipts(),
      fetchSubscriptionInvoices(),
    ]);
    if (methodsRes.success && methodsRes.data) {
      setBankAccounts(methodsRes.data.bankAccounts || []);
      setProviders(methodsRes.data.providers || []);
    }
    if (receiptsRes.success && Array.isArray(receiptsRes.data)) {
      setReceipts(receiptsRes.data);
    }
    if (invoicesRes.success && Array.isArray(invoicesRes.data)) {
      setInvoices(invoicesRes.data);
    }
    setLoadingBilling(false);
  }, []);

  useEffect(() => {
    void loadBillingData();
  }, [loadBillingData]);

  useEffect(() => {
    if (subscription?.planCode && plans.some((p) => p.code === subscription.planCode)) {
      setSelectedPlanCode(subscription.planCode === 'starter' ? 'pro' : subscription.planCode);
    }
  }, [subscription?.planCode, plans]);

  const handleActivatedOrSubmitted = async () => {
    await Promise.all([refreshSubscription(), loadBillingData()]);
  };

  const getPlanPrice = (planCode: string, cycle: BillingCycle): number => {
    const plan = plans.find((p) => p.code === planCode);
    if (!plan) return 0;
    return priceForCycle(plan, cycle);
  };

  const activePlanObj = plans.find((p) => p.code === selectedPlanCode) || plans[0];
  const expectedAmount = activePlanObj ? getPlanPrice(activePlanObj.code, billingCycle) : 0;

  const seatsLabel =
    subscription?.maxUsers === null
      ? `${subscription.activeUsersCount} / غير محدود`
      : `${subscription?.activeUsersCount ?? 1} / ${subscription?.maxUsers ?? 3}`;
  const periodEnd = subscription?.currentPeriodEnd || subscription?.trialEndsAt;
  const statusLabel = isReadOnly
    ? 'وضع القراءة فقط (منتهي)'
    : subscription?.status === 'trial'
      ? 'فترة تجريبية نشطة'
      : 'نشط ومفعّل';

  return (
    <PageContainer>
      <PageHeader
        title="إدارة الاشتراك والفوترة"
        subtitle={`الباقة الحالية: ${subscription?.planNameAr || '—'}`}
        icon={Crown}
        actions={
          <>
            <Badge tone={isReadOnly ? 'danger' : subscription?.status === 'trial' ? 'info' : 'success'}>
              {statusLabel}
            </Badge>
            <Badge tone="neutral">
              <Users className="w-3.5 h-3.5" aria-hidden="true" />
              المقاعد: <span className="tabular-nums" dir={subscription?.maxUsers === null ? undefined : 'ltr'}>
                {seatsLabel}
              </span>
            </Badge>
            {periodEnd && (
              <Badge tone="neutral">
                <CalendarClock className="w-3.5 h-3.5" aria-hidden="true" />
                ينتهي في: <span className="whitespace-nowrap">{new Date(periodEnd).toLocaleDateString('ar-LY')}</span>
              </Badge>
            )}
          </>
        }
      />

      <ResourceUsageCard subscription={subscription} />

      <section className="space-y-4" aria-labelledby="billing-plans-title">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h2 id="billing-plans-title" className="text-base font-bold text-ink flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-brand-primary" aria-hidden="true" />
            اختر الباقة المناسبة لنشاطك
          </h2>
          <div
            className="flex flex-wrap rounded-control bg-surface-muted p-0.5 gap-0.5 w-full sm:w-auto"
            role="group"
            aria-label="دورة الفوترة"
          >
            {CYCLE_OPTIONS.map((c) => {
              const active = billingCycle === c.id;
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setBillingCycle(c.id)}
                  aria-pressed={active}
                  className={`h-9 px-3 rounded-control text-xs font-semibold whitespace-nowrap transition-colors flex-1 sm:flex-initial cursor-pointer ${
                    active ? 'bg-surface-card text-brand-ink shadow-card' : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  {c.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {plans.map((plan) => {
            const isSelected = selectedPlanCode === plan.code;
            const isCurrent = subscription?.planCode === plan.code;
            const price = getPlanPrice(plan.code, billingCycle);
            const savings = cycleSavingsPercent(plan, billingCycle);
            const displayFeatures = plan.features.filter((f) => FEATURE_LABELS[f]);

            return (
              <button
                key={plan.code}
                type="button"
                onClick={() => setSelectedPlanCode(plan.code)}
                aria-pressed={isSelected}
                className={`text-start rounded-card border p-5 transition-colors flex flex-col justify-between bg-surface-card cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary ${
                  isSelected
                    ? 'border-brand-primary ring-2 ring-brand-soft-strong shadow-card'
                    : 'border-border-subtle shadow-card hover:border-border-strong'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="font-bold text-base text-ink">{plan.nameAr}</span>
                    {isCurrent && <Badge tone="brand">باقتك الحالية</Badge>}
                  </div>
                  <div className="mb-3 flex items-center gap-2 flex-wrap">
                    <span className="text-2xl font-bold text-ink whitespace-nowrap">
                      <span className="tabular-nums">{price}</span>{' '}
                      <span className="text-sm font-semibold text-ink-muted">{plan.currency}</span>
                    </span>
                    {savings > 0 && <Badge tone="success">وفّر {savings}%</Badge>}
                  </div>
                  <dl className="grid grid-cols-2 gap-x-3 gap-y-1.5 text-xs mb-4 rounded-control bg-surface-muted p-3">
                    <PlanLimit label="المستخدمون" value={plan.maxUsers === null ? 'غير محدود' : `حتى ${plan.maxUsers}`} />
                    <PlanLimit label="الموظفون" value={plan.maxEmployees == null ? 'غير محدود' : `حتى ${plan.maxEmployees}`} />
                    <PlanLimit label="أجهزة البصمة" value={plan.maxDevices == null ? 'غير محدود' : `حتى ${plan.maxDevices}`} />
                    <PlanLimit
                      label="التخزين"
                      value={plan.maxStorageMb == null ? 'غير محدود' : formatStorageMb(plan.maxStorageMb)}
                    />
                  </dl>
                  <ul className="space-y-1.5 text-xs text-ink">
                    {displayFeatures.map((feat) => (
                      <li key={feat} className="flex items-start gap-1.5">
                        <Check className="w-3.5 h-3.5 mt-px text-success-ink shrink-0" aria-hidden="true" />
                        <span>{FEATURE_LABELS[feat]}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div
                  className={`mt-4 w-full inline-flex items-center justify-center gap-1.5 h-9 rounded-control text-xs font-semibold ${
                    isSelected ? 'bg-brand-primary text-white' : 'bg-surface-muted text-ink'
                  }`}
                >
                  {isSelected && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
                  {isSelected ? 'تم اختيار هذه الباقة' : 'اختيار هذه الباقة'}
                </div>
              </button>
            );
          })}
        </div>
      </section>

      {activePlanObj && (
        <PaymentMethodsPanel
          selectedPlanCode={activePlanObj.code}
          selectedPlanNameAr={activePlanObj.nameAr}
          billingCycle={billingCycle}
          expectedAmount={expectedAmount}
          currency={activePlanObj.currency}
          bankAccounts={bankAccounts}
          providers={providers}
          onActivatedOrSubmitted={handleActivatedOrSubmitted}
        />
      )}

      <SubscriptionInvoicesCard
        invoices={invoices}
        loading={loadingBilling}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
      />

      <ReceiptsHistoryCard
        receipts={receipts}
        loading={loadingBilling}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
      />
    </PageContainer>
  );
};

const PlanLimit: React.FC<{ label: string; value: string }> = ({ label, value }) => (
  <div className="min-w-0">
    <dt className="text-[11px] text-ink-muted">{label}</dt>
    <dd className="font-semibold text-ink">{value}</dd>
  </div>
);
