import React from 'react';
import { RefreshCw, RotateCcw, SearchX } from 'lucide-react';
import type { AuditLogEntry } from '../../../../context/AuditLogContext';
import { Badge } from '../../../../components/ui/Badge';
import { EmptyState } from '../../../../components/ui/EmptyState';
import { formatAuditDateTime } from '../utils/auditLogHelpers';

export const AuditUser: React.FC<{
  log: AuditLogEntry;
  truncateClass?: string;
}> = ({ log, truncateClass = '' }) => {
  const name = log.userDisplayName || log.userName;
  return (
    <div className="flex min-w-0 items-center gap-2">
      <span
        className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-brand-soft text-xs font-black text-brand-ink"
        aria-hidden
      >
        {(name || 'U').charAt(0)}
      </span>
      <div className="min-w-0">
        <div className={`truncate text-xs font-bold text-ink ${truncateClass}`} title={name}>
          {name}
        </div>
        <div dir="ltr" className="text-end font-mono text-[10px] text-ink-muted">
          {log.userName ? `@${log.userName}` : '--'}
        </div>
      </div>
    </div>
  );
};

export const AuditEntity: React.FC<{ log: AuditLogEntry }> = ({ log }) => (
  <Badge tone="neutral" className="whitespace-nowrap">
    {log.entityType || '--'}
  </Badge>
);

export const AuditRef: React.FC<{ log: AuditLogEntry }> = ({ log }) =>
  log.entityId ? (
    <span dir="ltr" className="whitespace-nowrap font-mono text-xs font-bold tabular-nums text-brand-ink">
      {log.entityId}
    </span>
  ) : (
    <span className="font-mono text-xs text-ink-muted">--</span>
  );

export const RevertedBadge: React.FC<{ log: AuditLogEntry }> = ({ log }) => {
  const at = log.revertedAt ? formatAuditDateTime(log.revertedAt) : null;
  return (
    <Badge
      tone="neutral"
      className="whitespace-nowrap line-through"
      title={`تم التراجع في: ${at ? `${at.date} ${at.time}` : ''} بواسطة: ${log.revertedBy || ''}`}
    >
      <RotateCcw className="h-3 w-3" aria-hidden />
      تم التراجع
    </Badge>
  );
};

export const AuditLoading: React.FC = () => (
  <div role="status" className="flex flex-col items-center gap-2 p-12 text-sm text-ink-muted">
    <RefreshCw className="h-6 w-6 animate-spin text-brand-ink" aria-hidden />
    جارٍ تحميل سجل الحركات...
  </div>
);

export const AuditEmpty: React.FC = () => (
  <EmptyState
    icon={SearchX}
    title="لا توجد حركات مسجلة تطابق شروط التصفية"
    description="جرّب تغيير كلمات البحث أو إعادة ضبط الفلاتر"
  />
);
