import React, { useState } from 'react';
import { Sparkles, Clock, Settings, X } from 'lucide-react';
import type { TenantProfile } from '../../api/onboardingApi';

export interface TrialStatusBannerProps {
  tenantProfile: TenantProfile | null;
  onOpenSettings?: () => void;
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
}) => {
  const [dismissed, setDismissed] = useState(false);

  if (dismissed || !tenantProfile || tenantProfile.status !== 'trial') {
    return null;
  }

  const remainingDays = computeRemainingTrialDays(tenantProfile.trialEndsAt);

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
            الباقة الحالية: البداية (حتى {tenantProfile.maxUsers} مستخدمين) — رابط المنشأة:{' '}
            <span className="font-mono font-bold text-indigo-700" dir="ltr">
              {tenantProfile.slug}
            </span>
          </div>
        </div>
      </div>

      <div className="flex items-center gap-2">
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
