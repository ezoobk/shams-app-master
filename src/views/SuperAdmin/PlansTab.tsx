import React, { useState } from 'react';
import { Pencil, Tags } from 'lucide-react';
import type { AdminPlanView } from '../../api/superAdminApi';
import { Badge } from '../../components/ui/Badge';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { BILLING_CYCLE_LABELS_AR, BILLING_CYCLES, priceForCycle } from '../../config/billingCycles';
import { planFeatureLines, planQuotaLines } from '../../config/planMarketing';
import { useSubscription } from '../../context/SubscriptionContext';
import { arCount } from '../../utils/arabicCount';
import { formatStorageMb } from '../Billing/formatStorage';
import { PlanEditorModal } from './components/PlanEditorModal';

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
  const [editing, setEditing] = useState<AdminPlanView | null>(null);

  return (
    <div className="space-y-4">
      <Card>
        <h2 className="font-bold text-ink text-base">الباقات والأسعار</h2>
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
              <Card className="h-full flex flex-col gap-4">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="font-bold text-ink break-words">{plan.nameAr}</h3>
                    <p className="text-xs text-ink-muted">
                      <bdi>{plan.nameEn}</bdi>
                    </p>
                  </div>
                  <Badge tone={plan.usage.tenantsCount > 0 ? 'brand' : 'neutral'}>
                    {plan.usage.tenantsCount > 0 ? arCount(plan.usage.tenantsCount, COMPANIES) : 'بلا مشتركين'}
                  </Badge>
                </div>
                <dl className="grid grid-cols-2 gap-2 text-xs">
                  {BILLING_CYCLES.map((cycle) => (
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
                <Button variant="soft" size="sm" icon={Pencil} fullWidth onClick={() => setEditing(plan)}>
                  تعديل الباقة
                </Button>
              </Card>
            </li>
          ))}
        </ul>
      )}

      {editing && (
        <PlanEditorModal
          key={`${editing.code}-${editing.updatedAt}`}
          plan={editing}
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
