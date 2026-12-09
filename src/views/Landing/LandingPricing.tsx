import { useEffect, useState } from 'react';
import { Check, Loader2, Sparkles } from 'lucide-react';
import { fetchPlansCatalog, type PlanCatalogItem } from '../../api/subscriptionApi';
import {
  BILLING_CYCLES,
  BILLING_CYCLE_LABELS_AR,
  BILLING_CYCLE_MONTHS,
  cycleSavingsPercent,
  priceForCycle,
  type BillingCycle,
} from '../../config/billingCycles';
import { FEATURE_LABELS_AR, isFeatureKey } from '../../config/featureMap';
import { formatStorageMb } from '../Billing/formatStorage';
import { ALWAYS_INCLUDED_FEATURES } from './landingContent';
import { arCount, type ArNoun } from '../../utils/arabicCount';
import { Button } from '../../components/ui/Button';

const formatMoney = (value: number) => value.toLocaleString('ar-LY', { maximumFractionDigits: 2 });

const USERS: ArNoun = { one: 'مستخدم واحد', two: 'مستخدمان', few: 'مستخدمين', many: 'مستخدماً', hundred: 'مستخدم' };
const EMPLOYEES: ArNoun = { one: 'موظف واحد', two: 'موظفان', few: 'موظفين', many: 'موظفاً', hundred: 'موظف' };
const DEVICES: ArNoun = {
  one: 'جهاز بصمة واحد',
  two: 'جهازا بصمة',
  few: 'أجهزة بصمة',
  many: 'جهازاً للبصمة',
  hundred: 'جهاز بصمة',
};

function limitLines(plan: PlanCatalogItem): string[] {
  const lines = [plan.maxUsers === null ? 'عدد غير محدود من المستخدمين' : `حتى ${arCount(plan.maxUsers, USERS)}`];
  if (plan.maxEmployees !== null) lines.push(`حتى ${arCount(plan.maxEmployees, EMPLOYEES)} في الموارد البشرية`);
  if (plan.maxDevices !== null && plan.maxDevices > 0) lines.push(arCount(plan.maxDevices, DEVICES));
  lines.push(
    plan.maxStorageMb === null ? 'مساحة تخزين غير محدودة' : `مساحة تخزين ${formatStorageMb(plan.maxStorageMb)}`,
  );
  return lines;
}

function featureLines(plan: PlanCatalogItem): string[] {
  return plan.features
    .filter((f) => !ALWAYS_INCLUDED_FEATURES.has(f))
    .map((f) => (isFeatureKey(f) ? FEATURE_LABELS_AR[f] : f));
}

export function LandingPricing({ onStart }: { onStart: () => void }) {
  const [plans, setPlans] = useState<PlanCatalogItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [cycle, setCycle] = useState<BillingCycle>('monthly');

  useEffect(() => {
    let mounted = true;
    fetchPlansCatalog()
      .then((res) => {
        if (!mounted) return;
        if (res.success && Array.isArray(res.data)) setPlans(res.data);
        else setFailed(true);
      })
      .catch(() => mounted && setFailed(true));
    return () => {
      mounted = false;
    };
  }, []);

  const highlighted = plans && plans.length >= 3 ? plans[1].code : null;

  return (
    <section id="pricing" className="py-16 sm:py-20 scroll-mt-16">
      <div className="max-w-6xl mx-auto px-4">
        <div className="text-center max-w-2xl mx-auto mb-8">
          <h2 className="text-2xl sm:text-3xl font-bold text-ink">باقات تناسب حجم عملك</h2>
          <p className="mt-3 text-ink-muted">
            ابدأ بتجربة مجانية 14 يوماً، ثم اختر الباقة ومدة الاشتراك. كلما طالت المدة زاد التوفير.
          </p>
        </div>

        <div role="group" aria-label="مدة الاشتراك" className="flex flex-wrap justify-center gap-2 mb-10">
          {BILLING_CYCLES.map((c) => (
            <button
              key={c}
              type="button"
              aria-pressed={cycle === c}
              onClick={() => setCycle(c)}
              className={`px-4 min-h-10 rounded-full text-sm font-bold border transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary ${
                cycle === c
                  ? 'bg-brand-primary text-white border-brand-primary'
                  : 'bg-surface-card text-ink border-border-subtle hover:border-border-strong'
              }`}
            >
              {BILLING_CYCLE_LABELS_AR[c]}
            </button>
          ))}
        </div>

        {!plans && !failed && (
          <div className="flex justify-center py-12 text-ink-muted" role="status">
            <Loader2 className="w-6 h-6 animate-spin" aria-hidden="true" />
            <span className="sr-only">جارٍ تحميل الباقات</span>
          </div>
        )}
        {failed && (
          <p className="text-center text-ink-muted py-8">
            تعذّر تحميل الأسعار الآن. يمكنك بدء التجربة المجانية ومعرفة الأسعار من صفحة الاشتراك داخل المنصة.
          </p>
        )}

        {plans && (
          <ul className="grid gap-6 md:grid-cols-3 items-stretch">
            {plans.map((plan) => {
              const price = priceForCycle(plan, cycle);
              const months = BILLING_CYCLE_MONTHS[cycle];
              const saving = cycleSavingsPercent(plan, cycle);
              const isHighlighted = plan.code === highlighted;
              return (
                <li
                  key={plan.code}
                  className={`relative flex flex-col rounded-card bg-surface-card p-6 shadow-card border ${
                    isHighlighted
                      ? 'border-brand-primary ring-2 ring-brand-soft md:-translate-y-2'
                      : 'border-border-subtle'
                  }`}
                >
                  {isHighlighted && (
                    <span className="absolute -top-3 start-6 inline-flex items-center gap-1 rounded-full bg-brand-primary px-3 py-1 text-xs font-bold text-white">
                      <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
                      الأكثر اختياراً
                    </span>
                  )}
                  <h3 className="text-lg font-bold text-ink">{plan.nameAr}</h3>
                  <p className="mt-4 flex items-baseline gap-1.5">
                    <span className="text-3xl font-bold text-ink tabular-nums">{formatMoney(price)}</span>
                    <span className="text-sm text-ink-muted">
                      {plan.currency} / {BILLING_CYCLE_LABELS_AR[cycle]}
                    </span>
                  </p>
                  <p className="mt-1 min-h-5 text-xs text-ink-muted">
                    {months > 1 && `≈ ${formatMoney(price / months)} ${plan.currency} شهرياً`}
                    {saving > 0 && <span className="ms-2 font-bold text-success-ink">وفّر {saving}%</span>}
                  </p>

                  <ul className="mt-6 space-y-2.5 text-sm text-ink flex-1">
                    {[...limitLines(plan), ...featureLines(plan)].map((line) => (
                      <li key={line} className="flex items-start gap-2">
                        <Check className="w-4 h-4 mt-0.5 shrink-0 text-success-ink" aria-hidden="true" />
                        <span>{line}</span>
                      </li>
                    ))}
                  </ul>

                  <Button
                    size="lg"
                    fullWidth
                    variant={isHighlighted ? 'primary' : 'secondary'}
                    className="mt-6"
                    onClick={onStart}
                  >
                    ابدأ التجربة المجانية
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
