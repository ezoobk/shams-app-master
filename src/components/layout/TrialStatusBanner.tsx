import React, { useState } from 'react';
import { Sparkles, Clock, Settings, X, Lock, Crown, AlertTriangle, type LucideIcon } from 'lucide-react';
import type { TenantProfile } from '../../api/onboardingApi';
import { useSubscription } from '../../context/SubscriptionContext';
import { Badge } from '../ui/Badge';
import { Button, IconButton } from '../ui/Button';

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

type BannerTone = 'danger' | 'warning' | 'brand';

const TONE_CLASSES: Record<BannerTone, { box: string; icon: string }> = {
  danger: { box: 'border-s-danger-ink', icon: 'bg-danger-soft text-danger-ink' },
  warning: { box: 'border-s-warning-ink', icon: 'bg-warning-soft text-warning-ink' },
  brand: { box: 'border-s-brand-primary', icon: 'bg-brand-soft text-brand-ink' },
};

/** Shared frame for the subscription notices: tone stripe, icon, text and actions. */
export const BannerShell: React.FC<{
  tone: BannerTone;
  icon: LucideIcon;
  title: React.ReactNode;
  detail: React.ReactNode;
  actions: React.ReactNode;
  role?: 'status' | 'alert';
}> = ({ tone, icon: Icon, title, detail, actions, role = 'status' }) => (
  <div
    role={role}
    className={`mb-4 rounded-card border border-border-subtle border-s-4 bg-surface-card shadow-card px-4 py-3 flex flex-wrap items-center justify-between gap-3 ${TONE_CLASSES[tone].box}`}
    dir="rtl"
  >
    <div className="flex items-center gap-3 min-w-0">
      <span className={`w-9 h-9 rounded-control flex items-center justify-center shrink-0 ${TONE_CLASSES[tone].icon}`}>
        <Icon className="w-4 h-4" aria-hidden="true" />
      </span>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2 text-sm font-bold text-ink">{title}</div>
        <p className="text-xs text-ink-muted mt-0.5">{detail}</p>
      </div>
    </div>
    <div className="flex flex-wrap items-center gap-2">{actions}</div>
  </div>
);

export const DismissButton: React.FC<{ onClick: () => void }> = ({ onClick }) => (
  <IconButton
    icon={X}
    label="إخفاء التنبيه مؤقتاً"
    title="إخفاء التنبيه مؤقتاً"
    size="sm"
    variant="ghost"
    onClick={onClick}
  />
);

export const TrialStatusBanner: React.FC<TrialStatusBannerProps> = ({
  tenantProfile,
  onOpenSettings,
  onOpenBilling,
}) => {
  const [dismissed, setDismissed] = useState(false);
  const { subscription, isReadOnly } = useSubscription();

  if (isReadOnly || subscription?.expiryAlertLevel === 'expired') {
    return (
      <BannerShell
        tone="danger"
        role="alert"
        icon={Lock}
        title={<span>وضع القراءة فقط نشط — انتهت صلاحية الاشتراك أو الفترة التجريبية</span>}
        detail={
          subscription?.expiryAlertMessage ||
          'يمكنك استعراض البيانات وتصدير النسخ الاحتياطية فقط. لإعادة التعديل وإضافة السجلات يرجى ترقية أو تجديد الاشتراك.'
        }
        actions={
          <>
            {subscription && <Badge tone="danger">{subscription.planNameAr}</Badge>}
            {onOpenBilling && (
              <Button size="sm" variant="danger" icon={Crown} onClick={onOpenBilling}>
                تجديد / ترقية الاشتراك
              </Button>
            )}
          </>
        }
      />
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
      <BannerShell
        tone="warning"
        icon={AlertTriangle}
        title={
          <>
            <span>{subscription.expiryAlertMessage || 'اشتراكك يقترب من تاريخ الانتهاء'}</span>
            {subscription.daysRemaining !== null && (
              <Badge tone="warning">
                <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                {subscription.daysRemaining > 0 ? `متبقي ${subscription.daysRemaining} يوم` : 'ينتهي اليوم'}
              </Badge>
            )}
          </>
        }
        detail={
          <>
            الباقة الحالية: {subscription.planNameAr}
            {subscription.currentPeriodEnd
              ? ` — ينتهي في ${new Date(subscription.currentPeriodEnd).toLocaleDateString('ar-LY')}`
              : ''}
          </>
        }
        actions={
          <>
            {onOpenBilling && (
              <Button size="sm" icon={Crown} onClick={onOpenBilling}>
                تجديد الاشتراك الآن
              </Button>
            )}
            <DismissButton onClick={() => setDismissed(true)} />
          </>
        }
      />
    );
  }

  if (effectiveStatus !== 'trial' || !tenantProfile) {
    return null;
  }

  const remainingDays =
    subscription?.daysRemaining ?? computeRemainingDaysFallback(subscription?.trialEndsAt ?? tenantProfile.trialEndsAt);
  const trialExpiringSoon =
    subscription?.expiryAlertLevel === 'expiring_soon' || (remainingDays !== null && remainingDays <= 3);
  const seatLabel =
    subscription?.maxUsers === null
      ? 'غير محدود'
      : `${subscription?.activeUsersCount ?? 1} / ${subscription?.maxUsers ?? tenantProfile.maxUsers} مستخدمين`;

  return (
    <BannerShell
      tone={trialExpiringSoon ? 'warning' : 'brand'}
      icon={trialExpiringSoon ? AlertTriangle : Sparkles}
      title={
        <>
          <span>
            {trialExpiringSoon && subscription?.expiryAlertMessage
              ? subscription.expiryAlertMessage
              : `الفترة التجريبية نشطة (${tenantProfile.name})`}
          </span>
          {remainingDays !== null && (
            <Badge tone={trialExpiringSoon ? 'warning' : 'brand'}>
              <Clock className="w-3.5 h-3.5" aria-hidden="true" />
              {remainingDays > 0 ? `متبقي ${remainingDays} يوم` : 'تنتهي اليوم'}
            </Badge>
          )}
        </>
      }
      detail={
        <>
          الباقة: {subscription?.planNameAr || 'باقة البداية'} — المقاعد المستخدمة: {seatLabel}
        </>
      }
      actions={
        <>
          {onOpenBilling && (
            <Button size="sm" icon={Crown} onClick={onOpenBilling}>
              ترقية الباقة
            </Button>
          )}
          {!tenantProfile.onboardingCompleted && onOpenSettings && (
            <Button size="sm" variant="secondary" icon={Settings} onClick={onOpenSettings}>
              استكمال إعدادات الشركة
            </Button>
          )}
          <DismissButton onClick={() => setDismissed(true)} />
        </>
      }
    />
  );
};
