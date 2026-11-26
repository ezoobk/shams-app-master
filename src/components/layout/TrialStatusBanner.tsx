import React, { useState } from 'react';
import { Sparkles, Clock, Settings, X, Lock, Crown, AlertTriangle } from 'lucide-react';
import type { TenantProfile } from '../../api/onboardingApi';
import { useSubscription } from '../../context/SubscriptionContext';

export interface TrialStatusBannerProps {
  tenantProfile: TenantProfile | null;
  onOpenSettings?: () => void;
  onOpenBilling?: () => void;
}

function computeRemainingDaysFallback(targetIso: string | null | undefined): number | null {
  if (!targetIso) return null;
  const endMs = new Date(targetIso).getTime();
  if (!Number.isFinite(endMs)) return null;
  return Math.max(0, Math.ceil((endMs - Date.now()) / (24 * 60 * 60 * 1000)));
}

export const TrialStatusBanner: React.FC<TrialStatusBannerProps> = ({
  tenantProfile,
  onOpenSettings,
  onOpenBilling,
}) => {
  const [dismissed, setDismissed] = useState(false);
  const { subscription, isReadOnly } = useSubscription();

  if (isReadOnly || subscription?.expiryAlertLevel === 'expired') {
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
              {subscription?.expiryAlertMessage ||
                'يمكنك استعراض البيانات وتصدير النسخ الاحتياطية فقط. لإعادة التعديل وإضافة السجلات يرجى ترقية أو تجديد الاشتراك.'}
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

  if (dismissed) return null;

  const effectiveStatus = subscription?.status ?? tenantProfile?.status;

  // Paid active subscription expiring soon (<= 7 days)
  if (effectiveStatus === 'active') {
    if (subscription?.expiryAlertLevel !== 'expiring_soon') {
      return null;
    }

    return (
      <div
        className="mb-4 rounded-xl border border-amber-300 bg-gradient-to-l from-amber-50 via-orange-50 to-white px-4 py-3 shadow-sm flex flex-wrap items-center justify-between gap-3"
        dir="rtl"
      >
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-lg bg-amber-500 text-white flex items-center justify-center shrink-0 shadow-sm">
            <AlertTriangle className="w-4 h-4" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2 text-sm font-black text-amber-950">
              <span>{subscription.expiryAlertMessage || 'اشتراكك يقترب من تاريخ الانتهاء'}</span>
              {subscription.daysRemaining !== null && (
                <span className="inline-flex items-center gap-1 rounded-full bg-amber-200/70 text-amber-900 px-2.5 py-0.5 text-xs font-bold">
                  <Clock className="w-3.5 h-3.5" />
                  {subscription.daysRemaining > 0 ? `متبقي ${subscription.daysRemaining} يوم` : 'ينتهي اليوم'}
                </span>
              )}
            </div>
            <div className="text-xs text-amber-800 mt-0.5">
              الباقة الحالية: {subscription.planNameAr}
              {subscription.currentPeriodEnd
                ? ` — ينتهي في ${new Date(subscription.currentPeriodEnd).toLocaleDateString('ar-LY')}`
                : ''}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {onOpenBilling && (
            <button
              type="button"
              onClick={onOpenBilling}
              className="inline-flex items-center gap-1.5 rounded-lg bg-amber-600 hover:bg-amber-700 text-white px-3.5 py-1.5 text-xs font-bold transition-colors shadow-sm"
            >
              <Crown className="w-3.5 h-3.5" />
              <span>تجديد الاشتراك الآن</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setDismissed(true)}
            className="p-1.5 rounded-lg text-amber-500 hover:text-amber-700 hover:bg-amber-100 transition-colors"
            title="إخفاء التنبيه مؤقتاً"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>
    );
  }

  if (effectiveStatus !== 'trial' || !tenantProfile) {
    return null;
  }

  const remainingDays =
    subscription?.daysRemaining ?? computeRemainingDaysFallback(subscription?.trialEndsAt ?? tenantProfile.trialEndsAt);
  const trialExpiringSoon = subscription?.expiryAlertLevel === 'expiring_soon' || (remainingDays !== null && remainingDays <= 3);
  const seatLabel =
    subscription?.maxUsers === null
      ? 'غير محدود'
      : `${subscription?.activeUsersCount ?? 1} / ${subscription?.maxUsers ?? tenantProfile.maxUsers} مستخدمين`;

  return (
    <div
      className={`mb-4 rounded-xl border px-4 py-3 shadow-sm flex flex-wrap items-center justify-between gap-3 ${
        trialExpiringSoon
          ? 'border-amber-300 bg-gradient-to-l from-amber-50 via-yellow-50 to-white'
          : 'border-indigo-200 bg-gradient-to-l from-indigo-50 via-blue-50 to-white'
      }`}
      dir="rtl"
    >
      <div className="flex items-center gap-3">
        <div
          className={`w-9 h-9 rounded-lg text-white flex items-center justify-center shrink-0 shadow-sm ${
            trialExpiringSoon ? 'bg-amber-500' : 'bg-indigo-600'
          }`}
        >
          {trialExpiringSoon ? <AlertTriangle className="w-4 h-4" /> : <Sparkles className="w-4 h-4" />}
        </div>
        <div>
          <div className="flex flex-wrap items-center gap-2 text-sm font-bold text-slate-800">
            <span>
              {trialExpiringSoon && subscription?.expiryAlertMessage
                ? subscription.expiryAlertMessage
                : `الفترة التجريبية نشطة (${tenantProfile.name})`}
            </span>
            {remainingDays !== null && (
              <span
                className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${
                  trialExpiringSoon ? 'bg-amber-200/80 text-amber-900' : 'bg-indigo-100 text-indigo-700'
                }`}
              >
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
