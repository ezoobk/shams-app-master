import React, { useCallback, useEffect, useState } from 'react';
import { Crown, Building2, Users, Receipt, Ticket, Activity, KeyRound, ShieldCheck, RefreshCw, Tags, Megaphone, Landmark } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { Button } from '../../components/ui/Button';
import { PageHeader } from '../../components/ui/PageHeader';
import { SubTabNav, type SubTabItem } from '../../components/ui/SubTabNav';
import { useResponsiveViewMode } from '../../hooks/useResponsiveViewMode';
import {
  fetchAdminAgents,
  fetchAdminAuditLogs,
  fetchAdminPasswordResets,
  fetchAdminPlans,
  fetchAdminReceipts,
  fetchAdminSystemHealth,
  fetchAdminTenants,
  fetchAdminVouchers,
  type AdminAgentDeviceView,
  type AdminPasswordResetView,
  type AdminPlanView,
  type AdminReceiptView,
  type AdminTenantSummary,
  type PlatformSystemHealthView,
  type SuperAdminAuditLogView,
  type VoucherRecordView,
} from '../../api/superAdminApi';
import { TenantsManagerTab } from './TenantsManagerTab';
import { PlatformUsersTab } from './PlatformUsersTab';
import { PurchaseRequestsAdminTab } from './PurchaseRequestsAdminTab';
import { ReceiptsReviewTab } from './ReceiptsReviewTab';
import { VouchersManagerTab } from './VouchersManagerTab';
import { PlansTab } from './PlansTab';
import { PaymentSettingsTab } from './PaymentSettingsTab';
import { PasswordResetsTab } from './PasswordResetsTab';
import { AgentsAndHealthTab } from './AgentsAndHealthTab';
import { AdminAuditLogTab } from './AdminAuditLogTab';

type AdminSubTab = 'tenants' | 'users' | 'requests' | 'plans' | 'payment' | 'receipts' | 'vouchers' | 'recovery' | 'health' | 'audit';

export const SuperAdminDashboardView: React.FC = () => {
  const { currentUser, tenantProfile } = useAuth();
  const [subTab, setSubTab] = useState<AdminSubTab>('tenants');
  const [viewMode, setViewMode] = useResponsiveViewMode('super_admin_viewMode', 'table');
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ msg: string; isError: boolean } | null>(null);

  const [tenants, setTenants] = useState<AdminTenantSummary[]>([]);
  const [tenantSearch, setTenantSearch] = useState('');
  const [receipts, setReceipts] = useState<AdminReceiptView[]>([]);
  const [receiptStatusFilter, setReceiptStatusFilter] = useState('all');
  const [vouchers, setVouchers] = useState<VoucherRecordView[]>([]);
  const [plans, setPlans] = useState<AdminPlanView[]>([]);
  const [passwordResets, setPasswordResets] = useState<AdminPasswordResetView[]>([]);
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
    const [tRes, rRes, vRes, aRes, hRes, lRes, pRes, plRes] = await Promise.all([
      fetchAdminTenants(),
      fetchAdminReceipts(receiptStatusFilter),
      fetchAdminVouchers(100),
      fetchAdminAgents(),
      fetchAdminSystemHealth(),
      fetchAdminAuditLogs(auditFilter, 100),
      fetchAdminPasswordResets(),
      fetchAdminPlans(),
    ]);
    if (tRes.success && Array.isArray(tRes.data)) setTenants(tRes.data);
    if (rRes.success && Array.isArray(rRes.data)) setReceipts(rRes.data);
    if (vRes.success && Array.isArray(vRes.data)) setVouchers(vRes.data);
    if (aRes.success && Array.isArray(aRes.data)) setAgents(aRes.data);
    if (hRes.success && hRes.data) setHealth(hRes.data);
    if (lRes.success && Array.isArray(lRes.data)) setAuditLogs(lRes.data);
    if (pRes.success && Array.isArray(pRes.data)) setPasswordResets(pRes.data);
    if (plRes.success && Array.isArray(plRes.data)) setPlans(plRes.data);
    setLoading(false);
  }, [receiptStatusFilter, auditFilter]);

  useEffect(() => {
    if (currentUser?.role === 'super_admin') {
      void refreshAll();
    }
  }, [currentUser?.role, refreshAll]);

  const pendingReceiptsCount =
    health?.pendingReceiptsCount ?? receipts.filter((r) => r.status === 'pending_review').length;
  const positive = (n: number) => (n > 0 ? n : undefined);
  const tabs: SubTabItem[] = [
    { id: 'tenants', label: 'إدارة الشركات', icon: Building2, count: positive(tenants.length) },
    { id: 'users', label: 'مستخدمو المنصة', icon: Users },
    { id: 'requests', label: 'طلبات الشراء', icon: Megaphone },
    { id: 'plans', label: 'الباقات والأسعار', icon: Tags },
    { id: 'payment', label: 'حسابات الدفع', icon: Landmark },
    { id: 'receipts', label: 'مراجعة الإيصالات', icon: Receipt, count: positive(pendingReceiptsCount) },
    { id: 'vouchers', label: 'أكواد القسائم', icon: Ticket },
    {
      id: 'recovery',
      label: 'استعادة الدخول',
      icon: KeyRound,
      count: positive(passwordResets.filter((r) => r.status === 'pending').length),
    },
    { id: 'health', label: 'الخادم والوكلاء', icon: Activity },
    { id: 'audit', label: 'سجل التدقيق', icon: ShieldCheck },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="لوحة الإدارة العليا للمنصة (Super Admin)"
        subtitle="التحكم المركزي بالشركات المشتركة، مراجعة التحويلات البنكية، القسائم المشفرة، وحالة الوكلاء والخادم"
        icon={Crown}
        actions={
          <Button variant="secondary" icon={RefreshCw} loading={loading} onClick={() => void refreshAll()}>
            تحديث البيانات
          </Button>
        }
      />

      {notice && (
        <p
          role={notice.isError ? 'alert' : 'status'}
          className={`rounded-control px-4 py-3 text-sm font-medium ${
            notice.isError ? 'bg-danger-soft text-danger-ink' : 'bg-success-soft text-success-ink'
          }`}
        >
          {notice.msg}
        </p>
      )}

      <SubTabNav
        tabs={tabs}
        activeTab={subTab}
        onChange={(id) => {
          if (id === 'tenants') setTenantSearch('');
          setSubTab(id as AdminSubTab);
        }}
        ariaLabel="أقسام الإدارة العليا"
      />

      {subTab === 'tenants' && (
        <TenantsManagerTab
          key={tenantSearch}
          initialSearch={tenantSearch}
          tenants={tenants}
          plans={plans}
          currentTenantId={tenantProfile?.id ?? null}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          onRefresh={refreshAll}
          onNotify={notify}
        />
      )}
      {subTab === 'users' && (
        <PlatformUsersTab
          tenants={tenants}
          onNotify={notify}
          onOpenTenant={(tenantId) => {
            setTenantSearch(tenants.find((t) => t.id === tenantId)?.slug ?? '');
            setSubTab('tenants');
          }}
        />
      )}
      {subTab === 'requests' && <PurchaseRequestsAdminTab tenants={tenants} onNotify={notify} />}
      {subTab === 'plans' && <PlansTab plans={plans} onRefresh={refreshAll} onNotify={notify} />}
      {subTab === 'payment' && <PaymentSettingsTab onNotify={notify} />}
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
          plans={plans.filter((p) => p.isActive)}
          viewMode={viewMode}
          onViewModeChange={setViewMode}
          onRefresh={refreshAll}
          onNotify={notify}
        />
      )}
      {subTab === 'recovery' && (
        <PasswordResetsTab requests={passwordResets} onRefresh={refreshAll} onNotify={notify} />
      )}
      {subTab === 'health' && (
        <AgentsAndHealthTab health={health} agents={agents} viewMode={viewMode} onViewModeChange={setViewMode} />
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
