import React, { useCallback, useEffect, useState } from 'react';
import {
  Crown,
  Building2,
  Receipt,
  Ticket,
  Activity,
  ShieldCheck,
  RefreshCw,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useResponsiveViewMode } from '../../hooks/useResponsiveViewMode';
import {
  fetchAdminAgents,
  fetchAdminAuditLogs,
  fetchAdminReceipts,
  fetchAdminSystemHealth,
  fetchAdminTenants,
  fetchAdminVouchers,
  type AdminAgentDeviceView,
  type AdminReceiptView,
  type AdminTenantSummary,
  type PlatformSystemHealthView,
  type SuperAdminAuditLogView,
  type VoucherRecordView,
} from '../../api/superAdminApi';
import { TenantsManagerTab } from './TenantsManagerTab';
import { ReceiptsReviewTab } from './ReceiptsReviewTab';
import { VouchersManagerTab } from './VouchersManagerTab';
import { AgentsAndHealthTab } from './AgentsAndHealthTab';
import { AdminAuditLogTab } from './AdminAuditLogTab';

type AdminSubTab = 'tenants' | 'receipts' | 'vouchers' | 'health' | 'audit';

export const SuperAdminDashboardView: React.FC = () => {
  const { currentUser, tenantProfile } = useAuth();
  const [subTab, setSubTab] = useState<AdminSubTab>('tenants');
  const [viewMode, setViewMode] = useResponsiveViewMode('super_admin_viewMode', 'table');
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ msg: string; isError: boolean } | null>(null);

  const [tenants, setTenants] = useState<AdminTenantSummary[]>([]);
  const [receipts, setReceipts] = useState<AdminReceiptView[]>([]);
  const [receiptStatusFilter, setReceiptStatusFilter] = useState('all');
  const [vouchers, setVouchers] = useState<VoucherRecordView[]>([]);
  const [agents, setAgents] = useState<AdminAgentDeviceView[]>([]);
  const [health, setHealth] = useState<PlatformSystemHealthView | null>(null);
  const [auditLogs, setAuditLogs] = useState<SuperAdminAuditLogView[]>([]);
  const [auditFilter, setAuditFilter] = useState('all');

  const notify = useCallback((msg: string, isError = false) => {
    setNotice({ msg, isError });
    setTimeout(() => setNotice(null), 5000);
  }, []);

  const refreshAll = useCallback(async () => {
    setLoading(true);
    const [tRes, rRes, vRes, aRes, hRes, lRes] = await Promise.all([
      fetchAdminTenants(),
      fetchAdminReceipts(receiptStatusFilter),
      fetchAdminVouchers(100),
      fetchAdminAgents(),
      fetchAdminSystemHealth(),
      fetchAdminAuditLogs(auditFilter, 100),
    ]);
    if (tRes.success && Array.isArray(tRes.data)) setTenants(tRes.data);
    if (rRes.success && Array.isArray(rRes.data)) setReceipts(rRes.data);
    if (vRes.success && Array.isArray(vRes.data)) setVouchers(vRes.data);
    if (aRes.success && Array.isArray(aRes.data)) setAgents(aRes.data);
    if (hRes.success && hRes.data) setHealth(hRes.data);
    if (lRes.success && Array.isArray(lRes.data)) setAuditLogs(lRes.data);
    setLoading(false);
  }, [receiptStatusFilter, auditFilter]);

  useEffect(() => {
    if (currentUser?.role === 'super_admin') {
      void refreshAll();
    }
  }, [currentUser?.role, refreshAll]);

  const pendingReceiptsCount = health?.pendingReceiptsCount ?? receipts.filter((r) => r.status === 'pending_review').length;
  const tabs: Array<{ id: AdminSubTab; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }> = [
    { id: 'tenants', label: 'إدارة الشركات', icon: Building2, badge: tenants.length },
    { id: 'receipts', label: 'مراجعة الإيصالات', icon: Receipt, badge: pendingReceiptsCount },
    { id: 'vouchers', label: 'أكواد القسائم', icon: Ticket },
    { id: 'health', label: 'الخادم والوكلاء', icon: Activity },
    { id: 'audit', label: 'سجل التدقيق', icon: ShieldCheck },
  ];

  return (
    <div className="space-y-6">
      <div className="bg-gradient-to-l from-slate-900 via-indigo-950 to-slate-900 text-white rounded-2xl p-4 sm:p-6 shadow-lg flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-11 h-11 sm:w-12 sm:h-12 rounded-2xl bg-indigo-500/20 border border-indigo-400/30 flex items-center justify-center shrink-0">
            <Crown className="w-6 h-6 text-amber-400" />
          </div>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-black">لوحة الإدارة العليا للمنصة (Super Admin)</h1>
            <p className="text-xs text-slate-300 mt-0.5">
              التحكم المركزي بالشركات المشتركة، مراجعة التحويلات البنكية، القسائم المشفرة، وحالة الوكلاء والخادم
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => void refreshAll()}
          disabled={loading}
          className="min-h-[38px] inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-white text-xs font-bold border border-white/15 cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? 'animate-spin' : ''}`} />
          تحديث البيانات
        </button>
      </div>

      {notice && (
        <div
          className={`rounded-xl px-4 py-3 text-sm font-bold border ${
            notice.isError
              ? 'bg-red-50 text-red-800 border-red-200'
              : 'bg-emerald-50 text-emerald-800 border-emerald-200'
          }`}
        >
          {notice.msg}
        </div>
      )}

      <div className="flex flex-wrap gap-2">
        {tabs.map((tab) => {
          const Icon = tab.icon;
          const active = subTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setSubTab(tab.id)}
              className={`min-h-[38px] inline-flex items-center gap-2 px-3.5 sm:px-4 py-2 rounded-xl text-xs sm:text-sm font-bold border transition-all cursor-pointer ${
                active
                  ? 'bg-slate-900 text-white border-slate-900 shadow-sm'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Icon className="w-4 h-4 shrink-0" />
              <span>{tab.label}</span>
              {typeof tab.badge === 'number' && tab.badge > 0 && (
                <span className={`px-2 py-0.5 rounded-full text-[11px] tabular-nums ${active ? 'bg-amber-400 text-slate-900' : 'bg-slate-100 text-slate-700'}`}>
                  {tab.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {subTab === 'tenants' && (
        <TenantsManagerTab
          tenants={tenants}
          currentTenantId={tenantProfile?.id ?? null}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          onRefresh={refreshAll}
          onNotify={notify}
        />
      )}
      {subTab === 'receipts' && (
        <ReceiptsReviewTab
          receipts={receipts}
          statusFilter={receiptStatusFilter}
          onStatusFilterChange={setReceiptStatusFilter}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          onRefresh={refreshAll}
          onNotify={notify}
        />
      )}
      {subTab === 'vouchers' && (
        <VouchersManagerTab
          vouchers={vouchers}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          onRefresh={refreshAll}
          onNotify={notify}
        />
      )}
      {subTab === 'health' && (
        <AgentsAndHealthTab
          health={health}
          agents={agents}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
        />
      )}
      {subTab === 'audit' && (
        <AdminAuditLogTab
          logs={auditLogs}
          actionFilter={auditFilter}
          onActionFilterChange={setAuditFilter}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
        />
      )}
    </div>
  );
};
