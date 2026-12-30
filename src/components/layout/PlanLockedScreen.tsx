import React from 'react';
import { ArrowLeft, Check, Lock } from 'lucide-react';
import { Button } from '../ui/Button';
import { Card } from '../ui/Card';
import { SupportContact } from '../ui/SupportContact';
import { FEATURE_LABELS_AR, isFeatureKey } from '../../config/featureMap';
import { cheapestPlanWith, isOpenForAnotherActivity, MODULE_PITCH_AR } from '../../config/upgradeOffer';
import type { PlanCatalogItem, TenantSubscriptionStatus } from '../../api/subscriptionApi';

export interface PlanLockedScreenProps {
  feature: string;
  subscription: TenantSubscriptionStatus | null;
  plans: PlanCatalogItem[];
  /** Only the company admin can ask for another plan. */
  canUpgrade: boolean;
  onUpgrade: (planCode?: string) => void;
}

/** The page of a module the plan does not include: what it does, what it costs, and the way to ask for it. */
export const PlanLockedScreen: React.FC<PlanLockedScreenProps> = ({ feature, subscription, plans, canUpgrade, onUpgrade }) => {
  const known = isFeatureKey(feature);
  const pitch = known ? MODULE_PITCH_AR[feature] : undefined;
  const offer = cheapestPlanWith(feature, plans);
  return (
    <div className="max-w-xl mx-auto px-3 py-6 sm:py-10" data-testid="plan-locked-screen">
      <Card className="space-y-5">
        <div className="flex items-start gap-3">
          <span className="p-2.5 rounded-full bg-warning-soft text-warning-ink shrink-0">
            <Lock className="w-5 h-5" aria-hidden="true" />
          </span>
          <div className="min-w-0">
            <h1 className="text-xl font-bold text-ink">{pitch?.title ?? (known ? FEATURE_LABELS_AR[feature] : feature)}</h1>
            <p className="text-sm text-ink-muted mt-1">{pitch?.text ?? 'هذا القسم غير مشمول في باقتك الحالية.'}</p>
          </div>
        </div>

        {pitch && (
          <ul className="space-y-2 text-sm text-ink">
            {pitch.points.map((point) => (
              <li key={point} className="flex items-start gap-2">
                <Check className="w-4 h-4 mt-0.5 text-success-ink shrink-0" aria-hidden="true" />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        )}

        <div className="rounded-control bg-surface-muted p-4 space-y-1">
          {offer ? (
            <>
              <p className="text-sm text-ink">
                متاح ابتداءً من «<span className="font-semibold">{offer.planNameAr}</span>»
              </p>
              <p className="text-2xl font-bold text-ink">
                <span className="tabular-nums">{offer.price}</span>{' '}
                <span className="text-sm font-semibold text-ink-muted">
                  {offer.currency} / {offer.cycleLabelAr}
                </span>
              </p>
            </>
          ) : (
            <p className="text-sm text-ink">لا توجد باقة معروضة تشمله حالياً. تواصل مع إدارة المنصة لتفعيله.</p>
          )}
          {subscription?.planNameAr && <p className="text-xs text-ink-muted">باقتك الحالية: {subscription.planNameAr}</p>}
        </div>

        {isOpenForAnotherActivity(feature, subscription?.currentPlan?.features ?? []) && (
          <p className="text-sm text-ink">
            نشاطك مقاولات؟ أمر العمل المفتوح مشمول في باقتك الحالية بالسعر نفسه. اطلب من إدارة المنصة تغيير نوع نشاط شركتك.
          </p>
        )}

        {canUpgrade ? (
          <Button icon={ArrowLeft} onClick={() => onUpgrade(offer?.planCode)} className="w-full sm:w-auto">
            اطلب الترقية
          </Button>
        ) : (
          <p className="text-sm text-ink-muted">اطلب من مدير شركتك ترقية الباقة لفتح هذا القسم.</p>
        )}
        <SupportContact />
      </Card>
    </div>
  );
};
