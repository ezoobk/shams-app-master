import React from 'react';
import { Fingerprint, Gauge, HardDrive, UserCheck, Users } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { TenantSubscriptionStatus } from '../../api/subscriptionApi';
import { Card, CardHeader } from '../../components/ui/Card';
import { planHasDevices, planHasEmployees } from '../../config/planMarketing';
import { formatStorageMb } from './formatStorage';

const BYTES_PER_MB = 1024 * 1024;

interface MeterProps {
  icon: LucideIcon;
  label: string;
  used: number;
  max: number | null;
  format?: (value: number) => string;
}

const UsageMeter: React.FC<MeterProps> = ({ icon: Icon, label, used, max, format = (v) => String(v) }) => {
  const ratio = max && max > 0 ? Math.min(1, used / max) : 0;
  const full = max !== null && ratio >= 1;
  const tone =
    max === null ? 'bg-success-ink/35' : full ? 'bg-danger-ink' : ratio >= 0.8 ? 'bg-warning-ink' : 'bg-brand-primary';
  const width = max === null ? 100 : Math.max(2, ratio * 100);
  return (
    <div className="rounded-control border border-border-subtle p-3.5" data-testid={`usage-${label}`}>
      <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-0.5 text-xs font-semibold text-ink">
        <span className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <Icon className="w-4 h-4 text-ink-muted shrink-0" aria-hidden="true" />
          {label}
        </span>
        <span className="tabular-nums text-ink-muted whitespace-nowrap" dir="ltr">
          {format(used)} / {max === null ? '∞' : format(max)}
        </span>
      </div>
      <div
        className="mt-2 h-2 rounded-full bg-surface-muted overflow-hidden"
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={max ?? undefined}
        aria-valuenow={max === null ? undefined : used}
      >
        <div className={`h-full rounded-full ${tone}`} style={{ width: `${width}%` }} />
      </div>
      {full && <p className="mt-1.5 text-[11px] font-semibold text-danger-ink">تم بلوغ الحد الأقصى في باقتك الحالية.</p>}
    </div>
  );
};

/** Plan quota meters: users, fingerprint devices, active employees and file storage. */
export const ResourceUsageCard: React.FC<{ subscription: TenantSubscriptionStatus | null }> = ({ subscription }) => {
  if (!subscription) return null;
  const usage = subscription.usage;
  return (
    <Card>
      <CardHeader title="استهلاك موارد الباقة" icon={Gauge} />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <UsageMeter icon={Users} label="المستخدمون" used={subscription.activeUsersCount} max={subscription.maxUsers} />
        {planHasEmployees(subscription) && (
          <UsageMeter
            icon={UserCheck}
            label="الموظفون النشطون"
            used={usage?.activeEmployeesCount ?? 0}
            max={subscription.maxEmployees ?? null}
          />
        )}
        {planHasDevices(subscription) && (
          <UsageMeter
            icon={Fingerprint}
            label="أجهزة البصمة"
            used={usage?.activeDevicesCount ?? 0}
            max={subscription.maxDevices ?? null}
          />
        )}
        <UsageMeter
          icon={HardDrive}
          label="مساحة التخزين"
          used={(usage?.storageBytesUsed ?? 0) / BYTES_PER_MB}
          max={subscription.maxStorageMb ?? null}
          format={formatStorageMb}
        />
      </div>
    </Card>
  );
};
