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

  return (
    <div className="space-y-6 animate-in fade-in duration-300" dir="rtl">
      {/* Header Status Summary */}
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5">
          <div className={`w-12 h-12 rounded-2xl flex items-center justify-center text-white shadow-sm ${isReadOnly ? 'bg-red-600' : 'bg-blue-600'}`}>
            <Crown className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl font-black text-slate-800">إدارة الاشتراك والفوترة</h2>
            <p className="text-xs text-slate-500 mt-0.5">
              الباقة الحالية:{' '}
              <span className="font-bold text-slate-800">{subscription?.planNameAr || '—'}</span>{' '}
              — الحالة:{' '}
              <span className={`font-bold ${isReadOnly ? 'text-red-600' : 'text-emerald-700'}`}>
                {isReadOnly
                  ? 'وضع القراءة فقط (منتهي)'
                  : subscription?.status === 'trial'
                    ? 'فترة تجريبية نشطة'
                    : 'نشط ومفعّل'}
              </span>
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs font-bold">
          <div className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 text-slate-700 px-3.5 py-2">
            <Users className="w-4 h-4 text-blue-600" />
            <span>
              المقاعد:{' '}
              {subscription?.maxUsers === null
                ? `${subscription.activeUsersCount} / غير محدود`
                : `${subscription?.activeUsersCount ?? 1} / ${subscription?.maxUsers ?? 3}`}
            </span>
          </div>
          {(subscription?.currentPeriodEnd || subscription?.trialEndsAt) && (
            <div className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 text-slate-700 px-3.5 py-2">
              <CalendarClock className="w-4 h-4 text-indigo-600" />
              <span>
                ينتهي في:{' '}
                {new Date(subscription.currentPeriodEnd || subscription.trialEndsAt || '').toLocaleDateString('ar-LY')}
              </span>
            </div>
          )}
        </div>
      </div>

      <ResourceUsageCard subscription={subscription} />

      {/* Billing Cycle & Plan Cards */}
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <h3 className="text-base font-black text-slate-800 flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-blue-600" />
            اختر الباقة المناسبة لنشاطك
          </h3>
          <div className="flex flex-wrap rounded-xl bg-slate-200/70 p-1 gap-1 w-full sm:w-auto">
            {CYCLE_OPTIONS.map((c) => (
              <button
                key={c.id}
                type="button"
                onClick={() => setBillingCycle(c.id)}
                className={`min-h-[38px] px-3 py-1.5 rounded-lg text-xs font-bold transition-all flex-1 sm:flex-initial cursor-pointer ${
                  billingCycle === c.id ? 'bg-white text-slate-900 shadow-sm' : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {c.label}
              </button>
            ))}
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
                className={`text-start rounded-2xl border-2 p-5 transition-all flex flex-col justify-between ${
                  isSelected
                    ? 'border-blue-600 bg-blue-50/40 shadow-md'
                    : 'border-slate-200 bg-white hover:border-slate-300'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <span className="font-black text-base text-slate-900">{plan.nameAr}</span>
                    {isCurrent && (
                      <span className="text-[10px] font-bold bg-indigo-100 text-indigo-700 px-2.5 py-0.5 rounded-full">
                        باقتك الحالية
                      </span>
                    )}
                  </div>
                  <div className="text-2xl font-black text-blue-700 mb-1 flex items-center gap-2 flex-wrap">
                    <span>
                      {price} <span className="text-sm font-bold">{plan.currency}</span>
                    </span>
                    {savings > 0 && (
                      <span className="text-[10px] font-bold bg-emerald-100 text-emerald-700 px-2 py-0.5 rounded-full">
                        وفّر {savings}%
                      </span>
                    )}
                  </div>
                  <ul className="text-xs font-bold text-slate-500 mb-3 space-y-0.5">
                    <li>المستخدمون: {plan.maxUsers === null ? 'غير محدود' : `حتى ${plan.maxUsers} مستخدمين`}</li>
                    <li>الموظفون: {plan.maxEmployees == null ? 'غير محدود' : `حتى ${plan.maxEmployees} موظف`}</li>
                    <li>أجهزة البصمة: {plan.maxDevices == null ? 'غير محدود' : `حتى ${plan.maxDevices}`}</li>
                    <li>التخزين: {plan.maxStorageMb == null ? 'غير محدود' : formatStorageMb(plan.maxStorageMb)}</li>
                  </ul>
                  <ul className="space-y-1.5 text-xs text-slate-700">
                    {displayFeatures.map((feat) => (
                      <li key={feat} className="flex items-center gap-1.5">
                        <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                        <span>{FEATURE_LABELS[feat]}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className={`mt-4 w-full text-center py-2 rounded-xl text-xs font-bold ${isSelected ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-700'}`}>
                  {isSelected ? 'تم اختيار هذه الباقة' : 'اختيار هذه الباقة'}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      {/* Payment Form */}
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

      {/* Official Subscription Invoices */}
      <SubscriptionInvoicesCard
        invoices={invoices}
        loading={loadingBilling}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
      />

      {/* History */}
      <ReceiptsHistoryCard
        receipts={receipts}
        loading={loadingBilling}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
      />
    </div>
  );
};
