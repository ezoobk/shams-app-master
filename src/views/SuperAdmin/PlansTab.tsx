import React, { useState } from 'react';
import { Archive, ArchiveRestore, Copy, Pencil, Plus, Tags } from 'lucide-react';
import { setAdminPlanArchived, type AdminPlanView } from '../../api/superAdminApi';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { BILLING_CYCLE_LABELS_AR, priceForCycle } from '../../config/billingCycles';
import { planBillingCycles } from '../../config/planPricing';
import { planFeatureLines, planQuotaLines, TRIAL_PLAN_CODE } from '../../config/planMarketing';
import { useSubscription } from '../../context/SubscriptionContext';
import { useConfirm } from '../../context/ConfirmContext';
import { arCount } from '../../utils/arabicCount';
import { formatStorageMb } from '../Billing/formatStorage';
import { PlanEditorModal } from './components/PlanEditorModal';
import { DiscountCodesCard } from './components/DiscountCodesCard';

interface PlansTabProps {
  plans: AdminPlanView[];
  onRefresh: () => Promise<void>;
  onNotify: (msg: string, isError?: boolean) => void;
}

const COMPANIES = { one: 'شركة واحدة', two: 'شركتان', few: 'شركات', many: 'شركة', hundred: 'شركة' };

const formatPrice = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 3 });

/** The plans as subscribers see them, each with an editor for prices, limits and modules. */
export const PlansTab: React.FC<PlansTabProps> = ({ plans, onRefresh, onNotify }) => {
  const { refreshSubscription } = useSubscription();
  const confirm = useConfirm();
  const [editing, setEditing] = useState<{ plan: AdminPlanView | null; mode: 'edit' | 'create' } | null>(null);
  const [busyCode, setBusyCode] = useState('');

  const toggleArchive = async (plan: AdminPlanView) => {
    const archiving = plan.isActive;
    if (
      archiving &&
      !(await confirm({
        title: `أرشفة «${plan.nameAr}»`,
        message: 'تختفي من صفحات الأسعار ولا تُباع للشركات الجديدة، ويبقى مشتركوها عليها ويمكنهم التجديد.',
        confirmLabel: 'أرشفة',
        variant: 'danger',
      }))
    ) {
      return;
    }
    setBusyCode(plan.code);
    const res = await setAdminPlanArchived(plan.code, archiving);
    setBusyCode('');
    if (!res.success) {
      onNotify(res.error || 'تعذر تنفيذ العملية.', true);
      return;
    }
    onNotify(archiving ? `أُرشفت «${plan.nameAr}».` : `أُعيدت «${plan.nameAr}» للبيع.`);
    await onRefresh();
  };

  return (
    <div className="space-y-4">
      <Card>
        <div className="flex flex-wrap items-start justify-between gap-2">
          <h2 className="font-bold text-ink text-base">الباقات والأسعار</h2>
          <Button size="sm" icon={Plus} onClick={() => setEditing({ plan: null, mode: 'create' })}>
            باقة جديدة
          </Button>
        </div>
        <p className="text-xs text-ink-muted mt-1 leading-relaxed">
          الحدود والوحدات تسري فوراً على كل المشتركين في الباقة. الأسعار الجديدة تخص الاشتراكات والتجديدات القادمة،
          وتظهر في الصفحة التعريفية وصفحة الاشتراك عند فتحهما.
        </p>
      </Card>

      {plans.length === 0 ? (
        <Card flush>
          <EmptyState icon={Tags} title="لا توجد باقات." />
        </Card>
      ) : (
        <ul className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          {plans.map((plan) => (
            <li key={plan.code}>
              <Card className={`h-full flex flex-col gap-4 ${plan.isActive ? '' : 'opacity-75'}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="font-bold text-ink break-words">{plan.nameAr}</h3>
                    <p className="text-xs text-ink-muted">
                      <bdi>{plan.nameEn}</bdi> · <bdi dir="ltr">{plan.code}</bdi>
                    </p>
                  </div>
                  <Badge tone={plan.usage.tenantsCount > 0 ? 'brand' : 'neutral'}>
                    {plan.usage.tenantsCount > 0 ? arCount(plan.usage.tenantsCount, COMPANIES) : 'بلا مشتركين'}
                  </Badge>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {!plan.isActive && <Badge tone="neutral">مؤرشفة</Badge>}
                  {plan.isActive && !plan.isPublic && <Badge tone="warning">مخفية عن العملاء</Badge>}
                  {plan.code === TRIAL_PLAN_CODE && <Badge tone="info">باقة التجربة</Badge>}
                  {plan.badgeAr && <Badge tone="brand">{plan.badgeAr}</Badge>}
                  {plan.setupFee > 0 && (
                    <Badge tone="neutral">
                      رسوم إعداد {formatPrice(plan.setupFee)} {plan.currency}
                      {plan.setupFeeWaivedCycles.length > 0 &&
                        ` (تُلغى مع ${plan.setupFeeWaivedCycles.map((c) => BILLING_CYCLE_LABELS_AR[c]).join(' و')})`}
                    </Badge>
                  )}
                </div>
                {plan.descriptionAr && <p className="text-xs text-ink-muted">{plan.descriptionAr}</p>}
                <dl className="grid grid-cols-2 gap-2 text-xs">
                  {planBillingCycles(plan).map((cycle) => (
                    <div key={cycle} className="bg-surface-muted rounded-control px-3 py-2">
                      <dt className="text-ink-muted">{BILLING_CYCLE_LABELS_AR[cycle]}</dt>
                      <dd className="font-bold text-ink tabular-nums">
                        {formatPrice(priceForCycle(plan, cycle))} {plan.currency}
                      </dd>
                    </div>
                  ))}
                </dl>
                <ul className="flex-1 space-y-1 text-xs text-ink list-disc ps-4">
                  {[
                    ...planQuotaLines(plan),
                    plan.maxStorageMb === null
                      ? 'مساحة تخزين غير محدودة'
                      : `مساحة تخزين ${formatStorageMb(plan.maxStorageMb)}`,
                    ...planFeatureLines(plan),
                  ].map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
                <div className="grid grid-cols-3 gap-2">
                  <Button variant="soft" size="sm" icon={Pencil} onClick={() => setEditing({ plan, mode: 'edit' })}>
                    تعديل
                  </Button>
                  <Button variant="secondary" size="sm" icon={Copy} onClick={() => setEditing({ plan, mode: 'create' })}>
                    نسخ
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={plan.isActive ? Archive : ArchiveRestore}
                    loading={busyCode === plan.code}
                    disabled={plan.code === TRIAL_PLAN_CODE && plan.isActive}
                    title={plan.code === TRIAL_PLAN_CODE ? 'باقة التجربة لا تُؤرشف' : undefined}
                    onClick={() => void toggleArchive(plan)}
                  >
                    {plan.isActive ? 'أرشفة' : 'استعادة'}
                  </Button>
                </div>
              </Card>
            </li>
          ))}
        </ul>
      )}

      <DiscountCodesCard plans={plans} onNotify={onNotify} />

      {editing && (
        <PlanEditorModal
          key={`${editing.mode}-${editing.plan?.code ?? 'new'}-${editing.plan?.updatedAt ?? ''}`}
          plan={editing.plan}
          mode={editing.mode}
          onClose={() => setEditing(null)}
          onSaved={async (name) => {
            setEditing(null);
            onNotify(`حُفظت تعديلات «${name}».`);
            // The admin's own company may be on this plan, so its modules and prices reload too.
            await Promise.all([onRefresh(), refreshSubscription()]);
          }}
        />
      )}
    </div>
  );
};
