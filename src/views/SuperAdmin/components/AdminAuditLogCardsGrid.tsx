import React from 'react';
import type { SuperAdminAuditLogView } from '../../../api/superAdminApi';
import { adminActionBadge } from '../constants';
import { Badge } from '../../../components/ui/Badge';
import { Card } from '../../../components/ui/Card';

interface AdminAuditLogCardsGridProps {
  logs: SuperAdminAuditLogView[];
}

/** Mobile-first append-only admin audit log cards view preserving actor, action badge, tenant, reason, and JSON details. */
export const AdminAuditLogCardsGrid: React.FC<AdminAuditLogCardsGridProps> = ({ logs }) => {
  if (logs.length === 0) {
    return <Card className="text-center text-ink-muted text-sm">لا توجد حركات مسجلة في سجل الإدارة العليا بعد.</Card>;
  }

  return (
    <ul className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
      {logs.map((log) => {
        const badge = adminActionBadge(log.actionType);
        return (
          <li key={log.id}>
            <Card as="article" className="h-full space-y-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="font-bold text-ink text-xs font-mono">
                    <bdi>@{log.actorUsername}</bdi>
                  </p>
                  <p className="text-xs text-ink-muted tabular-nums mt-0.5">
                    {new Date(log.createdAt).toLocaleString('ar-LY')}
                  </p>
                </div>
                <Badge tone={badge.tone} className="shrink-0">
                  {badge.label}
                </Badge>
              </div>

              <div className="text-xs bg-surface-muted rounded-control p-2.5">
                <span className="text-xs text-ink-muted block">الشركة المستهدفة</span>
                <span className="font-bold text-ink">
                  {log.targetTenantName || log.targetTenantSlug || 'المنصة العامة'}
                </span>
              </div>

              <div className="text-xs space-y-1">
                <p className="font-bold text-ink break-words whitespace-pre-line">{log.reason || '—'}</p>
                {Object.keys(log.details || {}).length > 0 && (
                  <p
                    className="font-mono text-xs text-ink-muted bg-surface-muted p-2 rounded-control break-all"
                    dir="ltr"
                  >
                    {JSON.stringify(log.details)}
                  </p>
                )}
              </div>
            </Card>
          </li>
        );
      })}
    </ul>
  );
};
