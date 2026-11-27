import React from 'react';
import { ShieldCheck } from 'lucide-react';
import type { SuperAdminAuditLogView } from '../../api/superAdminApi';

interface AdminAuditLogTabProps {
  logs: SuperAdminAuditLogView[];
  actionFilter: string;
  onActionFilterChange: (next: string) => void;
}

const ACTION_LABELS: Record<string, { label: string; cls: string }> = {
  RECEIPT_APPROVED: { label: 'اعتماد إيصال', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' },
  RECEIPT_REJECTED: { label: 'رفض إيصال', cls: 'bg-red-50 text-red-700 border-red-200' },
  VOUCHERS_GENERATED: { label: 'توليد قسائم', cls: 'bg-indigo-50 text-indigo-700 border-indigo-200' },
  TENANT_STATUS_CHANGED: { label: 'تعديل حالة شركة', cls: 'bg-amber-50 text-amber-800 border-amber-200' },
  TENANT_PLAN_CHANGED: { label: 'تعديل باقة شركة', cls: 'bg-blue-50 text-blue-700 border-blue-200' },
};

export const AdminAuditLogTab: React.FC<AdminAuditLogTabProps> = ({
  logs,
  actionFilter,
  onActionFilterChange,
}) => {
  return (
    <div className="space-y-4">
      <div className="bg-white rounded-2xl border border-slate-200 shadow-sm p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <ShieldCheck className="w-5 h-5 text-indigo-600" />
          <div>
            <h3 className="font-black text-slate-800 text-base">سجل تدقيق الإدارة العليا غير القابل للتعديل</h3>
            <p className="text-xs text-slate-500">محمي بـ FORCE RLS وتريغر Append-Only يمنع التعديل أو الحذف نهائياً</p>
          </div>
        </div>
        <select
          value={actionFilter}
          onChange={(e) => onActionFilterChange(e.target.value)}
          className="px-3 py-2 text-sm border border-slate-200 rounded-xl bg-white font-bold text-slate-700"
        >
          <option value="all">جميع الإجراءات</option>
          <option value="RECEIPT_APPROVED">اعتماد الإيصالات</option>
          <option value="RECEIPT_REJECTED">رفض الإيصالات</option>
          <option value="VOUCHERS_GENERATED">توليد القسائم</option>
          <option value="TENANT_STATUS_CHANGED">تغيير حالة الشركات</option>
          <option value="TENANT_PLAN_CHANGED">تغيير الباقات</option>
        </select>
      </div>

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
                const badge = ACTION_LABELS[log.actionType] || {
                  label: log.actionType,
                  cls: 'bg-slate-100 text-slate-700 border-slate-300',
                };
                return (
                  <tr key={log.id} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                      {new Date(log.createdAt).toLocaleString('ar-LY')}
                    </td>
                    <td className="py-3 px-3 font-bold text-slate-800 text-xs">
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
    </div>
  );
};
