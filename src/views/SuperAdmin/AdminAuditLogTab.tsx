import React from 'react';
import { ShieldCheck } from 'lucide-react';
import type { SuperAdminAuditLogView } from '../../api/superAdminApi';
import type { ResponsiveViewMode } from '../../hooks/useResponsiveViewMode';
import { SuperAdminViewModeToggle } from './components/SuperAdminViewModeToggle';
import { AdminAuditLogCardsGrid } from './components/AdminAuditLogCardsGrid';
import { ADMIN_ACTION_LABELS } from './constants';

interface AdminAuditLogTabProps {
  logs: SuperAdminAuditLogView[];
  actionFilter: string;
  onActionFilterChange: (next: string) => void;
  viewMode: ResponsiveViewMode;
  onViewModeChange: (mode: ResponsiveViewMode) => void;
}

export const AdminAuditLogTab: React.FC<AdminAuditLogTabProps> = ({
  logs,
  actionFilter,
  onActionFilterChange,
  viewMode,
  onViewModeChange,
}) => {
  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-3.5 sm:p-4 flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <ShieldCheck className="w-5 h-5 text-indigo-600 shrink-0" />
          <div>
            <h3 className="font-black text-slate-800 text-base">سجل تدقيق الإدارة العليا غير القابل للتعديل</h3>
            <p className="text-xs text-slate-500">محمي بـ FORCE RLS وتريغر Append-Only يمنع التعديل أو الحذف نهائياً</p>
          </div>
        </div>
        <div className="flex items-center justify-between sm:justify-end gap-2.5 flex-wrap">
          <select
            value={actionFilter}
            onChange={(e) => onActionFilterChange(e.target.value)}
            className="min-h-[38px] px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white font-bold text-slate-700 flex-1 sm:flex-initial"
          >
            <option value="all">جميع الإجراءات</option>
            <option value="RECEIPT_APPROVED">اعتماد الإيصالات</option>
            <option value="RECEIPT_REJECTED">رفض الإيصالات</option>
            <option value="VOUCHERS_GENERATED">توليد القسائم</option>
            <option value="TENANT_STATUS_CHANGED">تغيير حالة الشركات</option>
            <option value="TENANT_PLAN_CHANGED">تغيير الباقات</option>
            <option value="TENANT_FEATURES_CHANGED">تعديل الوحدات</option>
          </select>
          <SuperAdminViewModeToggle viewMode={viewMode} onChange={onViewModeChange} />
        </div>
      </div>

      {viewMode === 'table' ? (
        <div className="bg-white rounded-2xl border border-slate-200 shadow-sm overflow-x-auto">
          <table className="w-full text-start text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-bold text-slate-600">
                <th className="py-3 px-4">الوقت</th>
                <th className="py-3 px-3">المنفّذ</th>
                <th className="py-3 px-3">الإجراء</th>
                <th className="py-3 px-3">الشركة المستهدفة</th>
                <th className="py-3 px-4">السبب والتفاصيل</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {logs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-slate-500 text-sm">
                    لا توجد حركات مسجلة في سجل الإدارة العليا بعد.
                  </td>
                </tr>
              ) : (
                logs.map((log) => {
                  const badge = ADMIN_ACTION_LABELS[log.actionType] || {
                    label: log.actionType,
                    cls: 'bg-slate-100 text-slate-700 border-slate-300',
                  };
                  return (
                    <tr key={log.id} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap font-mono tabular-nums">
                        {new Date(log.createdAt).toLocaleString('ar-LY')}
                      </td>
                      <td className="py-3 px-3 font-bold text-slate-800 text-xs font-mono">
                        @{log.actorUsername}
                      </td>
                      <td className="py-3 px-3">
                        <span className={`inline-flex px-2.5 py-0.5 rounded-full text-xs font-bold border ${badge.cls}`}>
                          {badge.label}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-xs text-slate-700">
                        {log.targetTenantName || log.targetTenantSlug || 'المنصة العامة'}
                      </td>
                      <td className="py-3 px-4 text-xs text-slate-600">
                        <div className="font-bold text-slate-800">{log.reason || '—'}</div>
                        {Object.keys(log.details || {}).length > 0 && (
                          <div className="font-mono text-[11px] text-slate-500 mt-1 break-all">
                            {JSON.stringify(log.details)}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <AdminAuditLogCardsGrid logs={logs} />
      )}
    </div>
  );
};
