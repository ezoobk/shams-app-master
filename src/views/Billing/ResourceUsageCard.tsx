import React from 'react';
import { Fingerprint, HardDrive, UserCheck, Users } from 'lucide-react';
import type { TenantSubscriptionStatus } from '../../api/subscriptionApi';
import { formatStorageMb } from './formatStorage';

const BYTES_PER_MB = 1024 * 1024;

interface MeterProps {
  icon: React.ReactNode;
  label: string;
  used: number;
  max: number | null;
  format?: (value: number) => string;
}

const UsageMeter: React.FC<MeterProps> = ({ icon, label, used, max, format = (v) => String(v) }) => {
  const ratio = max && max > 0 ? Math.min(1, used / max) : 0;
  const tone = max === null ? 'bg-emerald-500' : ratio >= 1 ? 'bg-red-500' : ratio >= 0.8 ? 'bg-amber-500' : 'bg-blue-600';
  return (
    <div className="rounded-xl border border-slate-200 p-3.5" data-testid={`usage-${label}`}>
      <div className="flex items-center justify-between gap-2 text-xs font-bold text-slate-700">
        <span className="inline-flex items-center gap-1.5">
          {icon}
          {label}
        </span>
        <span className="tabular-nums text-slate-600" dir="ltr">
          {format(used)} / {max === null ? '∞' : format(max)}
        </span>
      </div>
      <div className="mt-2 h-2 rounded-full bg-slate-100 overflow-hidden">
        <div className={`h-full rounded-full ${tone}`} style={{ width: `${max === null ? 100 : Math.max(2, ratio * 100)}%`, opacity: max === null ? 0.35 : 1 }} />
      </div>
      {max !== null && ratio >= 1 && (
        <p className="mt-1.5 text-[11px] font-bold text-red-600">تم بلوغ الحد الأقصى في باقتك الحالية.</p>
      )}
    </div>
  );
};

/** Plan quota meters: users, fingerprint devices, active employees and file storage. */
export const ResourceUsageCard: React.FC<{ subscription: TenantSubscriptionStatus | null }> = ({ subscription }) => {
  if (!subscription) return null;
  const usage = subscription.usage;
  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-5 space-y-3">
      <h3 className="text-base font-black text-slate-800">استهلاك موارد الباقة</h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <UsageMeter
          icon={<Users className="w-4 h-4 text-blue-600" />}
          label="المستخدمون"
          used={subscription.activeUsersCount}
          max={subscription.maxUsers}
        />
        <UsageMeter
          icon={<UserCheck className="w-4 h-4 text-indigo-600" />}
          label="الموظفون النشطون"
          used={usage?.activeEmployeesCount ?? 0}
          max={subscription.maxEmployees ?? null}
        />
        <UsageMeter
          icon={<Fingerprint className="w-4 h-4 text-violet-600" />}
          label="أجهزة البصمة"
          used={usage?.activeDevicesCount ?? 0}
          max={subscription.maxDevices ?? null}
        />
        <UsageMeter
          icon={<HardDrive className="w-4 h-4 text-emerald-600" />}
          label="مساحة التخزين"
          used={(usage?.storageBytesUsed ?? 0) / BYTES_PER_MB}
          max={subscription.maxStorageMb ?? null}
          format={formatStorageMb}
        />
      </div>
    </div>
  );
};
