import React, { useState } from 'react';
import { Sparkles, Clock, Settings, X, Lock, Crown } from 'lucide-react';
import type { TenantProfile } from '../../api/onboardingApi';
import { useSubscription } from '../../context/SubscriptionContext';

export interface TrialStatusBannerProps {
  tenantProfile: TenantProfile | null;
  onOpenSettings?: () => void;
  onOpenBilling?: () => void;
}

function computeRemainingTrialDays(trialEndsAt: string | null): number | null {
  if (!trialEndsAt) return null;
  const endMs = new Date(trialEndsAt).getTime();
  if (!Number.isFinite(endMs)) return null;
  const diffDays = Math.ceil((endMs - Date.now()) / (24 * 60 * 60 * 1000));
  return Math.max(0, diffDays);
}

export const TrialStatusBanner: React.FC<TrialStatusBannerProps> = ({
  tenantProfile,
  onOpenSettings,
  onOpenBilling,
}) => {
  const [dismissed, setDismissed] = useState(false);
  const { subscription, isReadOnly } = useSubscription();

  if (isReadOnly) {
    return (
      <div
        className="mb-4 rounded-xl border border-red-300 bg-gradient-to-l from-red-50 via-amber-50 to-white px-4 py-3 shadow-sm flex flex-wrap items-center justify-between gap-3"
        dir="rtl"
      >
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-red-600 text-white flex items-center justify-center shrink-0 shadow-sm">
            <Lock className="w-4 h-4" />
          </div>
          <div>
            <div className="text-sm font-black text-red-900">
              وضع القراءة فقط نشط — انتهت صلاحية الاشتراك أو الفترة التجريبية
            </div>
            <div className="text-xs text-red-700 mt-0.5">
              يمكنك استعراض البيانات وتصدير النسخ الاحتياطية فقط. لإعادة التعديل وإضافة السجلات يرجى ترقية أو تجديد الاشتراك.
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {subscription && (
            <span className="text-xs font-bold bg-red-100 text-red-800 border border-red-200 px-3 py-1 rounded-full">
              {subscription.planNameAr}
            </span>
          )}
          {onOpenBilling && (
            <button
              type="button"
              onClick={onOpenBilling}
              className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 hover:bg-red-700 text-white px-3.5 py-1.5 text-xs font-bold transition-colors shadow-sm"
            >
              <Crown className="w-3.5 h-3.5" />
              <span>تجديد / ترقية الاشتراك</span>
            </button>
          )}
        </div>
      </div>
    );
  }

  const effectiveStatus = subscription?.status ?? tenantProfile?.status;
  if (dismissed || effectiveStatus !== 'trial' || !tenantProfile) {
    return null;
  }

  const remainingDays = computeRemainingTrialDays(
    subscription?.trialEndsAt ?? tenantProfile.trialEndsAt
  );
  const seatLabel =
    subscription?.maxUsers === null
      ? 'غير محدود'
      : `${subscription?.activeUsersCount ?? 1} / ${subscription?.maxUsers ?? tenantProfile.maxUsers} مستخدمين`;

  return (
    <div
      className="mb-4 rounded-xl border border-indigo-200 bg-gradient-to-l from-indigo-50 via-blue-50 to-white px-4 py-3 shadow-sm flex flex-wrap items-center justify-between gap-3"
      dir="rtl"
    >
      <div className="flex items-center gap-3">
        <div className="w-9 h-9 rounded-lg bg-indigo-600 text-white flex items-center justify-center shrink-0 shadow-sm">
          <Sparkles className="w-4 h-4" />
        </div>
        <div>
          <div className="flex flex-wrap items-center gap-2 text-sm font-bold text-slate-800">
            <span>الفترة التجريبية نشطة ({tenantProfile.name})</span>
            {remainingDays !== null && (
              <span className="inline-flex items-center gap-1 rounded-full bg-indigo-100 text-indigo-700 px-2.5 py-0.5 text-xs font-bold">
                <Clock className="w-3.5 h-3.5" />
                {remainingDays > 0 ? `متبقي ${remainingDays} يوم` : 'تنتهي اليوم'}
              </span>
            )}
          </div>
          <div className="text-xs text-slate-600 mt-0.5">
            الباقة: {subscription?.planNameAr || 'باقة البداية'} — المقاعد المستخدمة: {seatLabel}
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2">
        {onOpenBilling && (
          <button
            type="button"
            onClick={onOpenBilling}
            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 text-xs font-bold transition-colors shadow-sm"
          >
            <Crown className="w-3.5 h-3.5" />
            <span>ترقية الباقة</span>
          </button>
        )}
        {!tenantProfile.onboardingCompleted && onOpenSettings && (
          <button
            type="button"
            onClick={onOpenSettings}
            className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1.5 text-xs font-bold transition-colors shadow-sm"
          >
            <Settings className="w-3.5 h-3.5" />
            <span>استكمال إعدادات الشركة</span>
          </button>
        )}
        <button
          type="button"
          onClick={() => setDismissed(true)}
          className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 hover:bg-slate-200/60 transition-colors"
          title="إخفاء التنبيه مؤقتاً"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
