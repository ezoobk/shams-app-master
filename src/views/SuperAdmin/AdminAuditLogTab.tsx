import React from 'react';
import { ShieldCheck } from 'lucide-react';
import type { SuperAdminAuditLogView } from '../../api/superAdminApi';
import type { ResponsiveViewMode } from '../../hooks/useResponsiveViewMode';
import { SuperAdminViewModeToggle } from './components/SuperAdminViewModeToggle';
import { AdminAuditLogCardsGrid } from './components/AdminAuditLogCardsGrid';
import { adminActionBadge } from './constants';
import { Badge } from '../../components/ui/Badge';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { Select } from '../../components/ui/Field';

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
      <Card className="flex flex-col sm:flex-row flex-wrap items-stretch sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 min-w-0">
          <ShieldCheck className="w-5 h-5 text-brand-ink shrink-0" aria-hidden="true" />
          <div>
            <h2 className="font-bold text-ink text-base">سجل تدقيق الإدارة العليا غير القابل للتعديل</h2>
            <p className="text-xs text-ink-muted">محمي بـ FORCE RLS وتريغر Append-Only يمنع التعديل أو الحذف نهائياً</p>
          </div>
        </div>
        <div className="flex items-center justify-between sm:justify-end gap-2.5 flex-wrap">
          <Select
            aria-label="تصفية حسب الإجراء"
            value={actionFilter}
            onChange={(e) => onActionFilterChange(e.target.value)}
            className="flex-1 sm:flex-initial sm:w-56"
          >
            <option value="all">جميع الإجراءات</option>
            <option value="RECEIPT_APPROVED">اعتماد الإيصالات</option>
            <option value="RECEIPT_REJECTED">رفض الإيصالات</option>
            <option value="VOUCHERS_GENERATED">توليد القسائم</option>
            <option value="TENANT_STATUS_CHANGED">تغيير حالة الشركات</option>
            <option value="TENANT_PLAN_CHANGED">تغيير الباقات</option>
            <option value="TENANT_FEATURES_CHANGED">تعديل الوحدات</option>
            <option value="PLAN_UPDATED">تعديل الباقات والأسعار</option>
            <option value="ACCOUNT_RECOVERY_ISSUED">روابط استعادة الدخول</option>
            <option value="ACCOUNT_RECOVERY_DISMISSED">إغلاق طلبات الاستعادة</option>
            <option value="USER_SUSPENDED">إيقاف المستخدمين</option>
            <option value="USER_ACTIVATED">تفعيل المستخدمين</option>
            <option value="PURCHASE_REQUEST_FROZEN">تجميد طلبات الشراء</option>
            <option value="PURCHASE_REQUEST_UNFROZEN">فكّ تجميد طلبات الشراء</option>
            <option value="PURCHASE_REQUEST_DELETED">حذف طلبات الشراء</option>
          </Select>
          <SuperAdminViewModeToggle viewMode={viewMode} onChange={onViewModeChange} />
        </div>
      </Card>

      {logs.length === 0 ? (
        <Card flush>
          <EmptyState icon={ShieldCheck} title="لا توجد حركات مسجلة في سجل الإدارة العليا بعد." />
        </Card>
      ) : viewMode === 'table' ? (
        <Card flush>
          <div className="relative overflow-x-auto">
            <table className="w-full text-start text-sm min-w-[48rem]">
              <thead>
                <tr className="border-b border-border-subtle bg-surface-muted text-xs text-ink-muted">
                  <th className="py-3 px-4 text-start">الوقت</th>
                  <th className="py-3 px-3 text-start">المنفّذ</th>
                  <th className="py-3 px-3 text-start">الإجراء</th>
                  <th className="py-3 px-3 text-start">الشركة المستهدفة</th>
                  <th className="py-3 px-4 text-start">السبب والتفاصيل</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {logs.map((log) => {
                  const badge = adminActionBadge(log.actionType);
                  return (
                    <tr key={log.id} className="hover:bg-surface-muted/50">
                      <td className="py-3 px-4 text-xs text-ink-muted whitespace-nowrap tabular-nums">
                        {new Date(log.createdAt).toLocaleString('ar-LY')}
                      </td>
                      <td className="py-3 px-3 font-bold text-ink text-xs font-mono">
                        <bdi>@{log.actorUsername}</bdi>
                      </td>
                      <td className="py-3 px-3">
                        <Badge tone={badge.tone}>{badge.label}</Badge>
                      </td>
                      <td className="py-3 px-3 text-xs text-ink">
                        {log.targetTenantName || log.targetTenantSlug || 'المنصة العامة'}
                      </td>
                      <td className="py-3 px-4 text-xs text-ink-muted">
                        <p className="font-bold text-ink whitespace-pre-line">{log.reason || '—'}</p>
                        {Object.keys(log.details || {}).length > 0 && (
                          <p className="font-mono text-xs text-ink-muted mt-1 break-all" dir="ltr">
                            {JSON.stringify(log.details)}
                          </p>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Card>
      ) : (
        <AdminAuditLogCardsGrid logs={logs} />
      )}
    </div>
  );
};
