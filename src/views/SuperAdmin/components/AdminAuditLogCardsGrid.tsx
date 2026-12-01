import React from 'react';
import type { SuperAdminAuditLogView } from '../../../api/superAdminApi';
import { ADMIN_ACTION_LABELS } from '../constants';

interface AdminAuditLogCardsGridProps {
  logs: SuperAdminAuditLogView[];
}

/** Mobile-first append-only admin audit log cards view preserving actor, action badge, tenant, reason, and JSON details. */
export const AdminAuditLogCardsGrid: React.FC<AdminAuditLogCardsGridProps> = ({ logs }) => {
  if (logs.length === 0) {
    return (
      <div className="bg-white rounded-2xl border border-slate-200 p-8 text-center text-slate-500 text-sm shadow-sm">
        لا توجد حركات مسجلة في سجل الإدارة العليا بعد.
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
      {logs.map((log) => {
        const badge = ADMIN_ACTION_LABELS[log.actionType] || {
          label: log.actionType,
          cls: 'bg-slate-100 text-slate-700 border-slate-300',
        };

        return (
          <div key={log.id} className="bg-white rounded-2xl border border-slate-200 p-4 shadow-sm space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="font-bold text-slate-800 text-xs font-mono">@{log.actorUsername}</div>
                <div className="text-[11px] text-slate-500 font-mono tabular-nums mt-0.5">
                  {new Date(log.createdAt).toLocaleString('ar-LY')}
                </div>
              </div>
              <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-bold border shrink-0 ${badge.cls}`}>
                {badge.label}
              </span>
            </div>

            <div className="text-xs bg-slate-50 rounded-xl p-2.5 border border-slate-100">
              <span className="text-[10px] text-slate-500 block">الشركة المستهدفة</span>
              <span className="font-bold text-slate-700">
                {log.targetTenantName || log.targetTenantSlug || 'المنصة العامة'}
              </span>
            </div>

            <div className="text-xs text-slate-600 space-y-1">
              <div className="font-bold text-slate-800 break-words">{log.reason || '—'}</div>
              {Object.keys(log.details || {}).length > 0 && (
                <div className="font-mono text-[11px] text-slate-500 bg-slate-50 p-2 rounded-lg border border-slate-100 break-all">
                  {JSON.stringify(log.details)}
                </div>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};
