import React from 'react';
import { Lock } from 'lucide-react';
import { Button } from '../ui/Button';
import { FEATURE_LABELS_AR, featureLockedMessageAr, isFeatureKey } from '../../config/featureMap';

export interface PlanLockedScreenProps {
  feature: string;
  planNameAr?: string | null;
  onUpgrade: () => void;
}

/** Full-page notice shown when a tab's module is not included in the tenant's entitlements. */
export const PlanLockedScreen: React.FC<PlanLockedScreenProps> = ({ feature, planNameAr, onUpgrade }) => {
  const label = isFeatureKey(feature) ? FEATURE_LABELS_AR[feature] : feature;
  return (
    <div
      className="flex flex-col items-center justify-center h-[60vh] text-center px-4 animate-in fade-in zoom-in-95 duration-300"
      data-testid="plan-locked-screen"
    >
      <div className="bg-warning-soft p-6 rounded-full mb-6">
        <Lock className="w-16 h-16 text-warning-ink" aria-hidden="true" />
      </div>
      <h2 className="text-2xl font-bold text-ink mb-3">وحدة {label} غير مفعّلة</h2>
      <p className="text-ink-muted text-base max-w-md mb-2">{featureLockedMessageAr(feature)}</p>
      <p className="text-ink-muted text-sm mb-5">
        باقتك الحالية: <span className="font-bold">{planNameAr ?? 'الأساسية'}</span>
      </p>
      <Button onClick={onUpgrade}>عرض الباقات في صفحة الاشتراك والفوترة</Button>
    </div>
  );
};
