import React, { useState, useEffect } from 'react';
import { useHR } from '../../context/HRContext';
import { useAuth } from '../../context/AuthContext';
import { useNavigation } from '../../context/NavigationContext';
import { useDirectZkSync } from '../../hooks/useDirectZkSync';
import { useSubscription } from '../../context/SubscriptionContext';
import { SubTabNav } from '../../components/ui/SubTabNav';
import { PageContainer } from '../../components/ui/PageContainer';
import { Badge } from '../../components/ui/Badge';
import { Button, IconButton } from '../../components/ui/Button';
import {
  Clock, Users, Calendar, DollarSign, FileText, Settings, ArrowRightLeft, TrendingUp,
  RefreshCw, CheckCircle2, AlertCircle, X, ShieldCheck, SlidersHorizontal
} from 'lucide-react';

import { AttendanceView } from './AttendanceView';
import { OvertimeView } from './OvertimeView';
import { EmployeesView } from './EmployeesView';
import { ShiftsView } from './ShiftsView';
import { TransactionsView } from './TransactionsView';
import { PayrollView } from './PayrollView';
import { MonthlyReportView } from './MonthlyReportView';
import { HRRulesView } from './HRRulesView';
import { ZKSettingsView } from './ZKSettingsView';

/** HR tabs that belong to payroll; hidden when the company has attendance only. */
const PAYROLL_TABS = new Set(['overtime', 'transactions', 'payroll']);

interface HRViewProps {
  refreshKey?: number;
}

export const HRView: React.FC<HRViewProps> = ({ refreshKey }) => {
  const { hasFeature, isLoading: subLoading } = useSubscription();
  const {
    employees,
    shifts,
    attendanceLogs,
    payrollRecords,
    triggerSync,
    isSyncing
  } = useHR();

  const { navParams, updateNavParams } = useNavigation();
  const setActiveTab = (tab: string) => updateNavParams({ hrTab: tab });
  const directZkSync = useDirectZkSync();
  const { currentUser } = useAuth();
  const isAdmin = currentUser?.role === 'admin' || currentUser?.role === 'super_admin';
  const [showStatusBanner, setShowStatusBanner] = useState(true);
  const [autoSyncState, setAutoSyncState] = useState<{
    status: 'idle' | 'syncing' | 'success' | 'error';
    message?: string;
    count?: number;
    time?: string;
  }>({ status: 'idle' });

  // دالة تنفيذ سحب البصمات
  const executeSync = async (isBackground = false) => {
    if (!isBackground) {
      setAutoSyncState({ status: 'syncing' });
      setShowStatusBanner(true);
    }
    try {
      const res = await triggerSync({
        logsOnly: true,
        silentOnAgentRequired: isBackground,
      });
      if (res.success) {
        const count = res.insertedLogsCount ?? 0;
        const timeStr = new Date().toLocaleTimeString('ar-LY', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
        setShowStatusBanner(true);
        setAutoSyncState({
          status: 'success',
          count,
          time: timeStr,
          message: count > 0
            ? `تم سحب وتحديث البصمات آلياً بنجاح (تم استيراد ${count} حركة جديدة)`
            : 'تم التحقق من جهاز البصمة آلياً (جميع الحركات محدثة ولا توجد حركات جديدة)'
        });
      } else {
        if (res.inProgress) {
          return;
        }
        if (isBackground && (res.silent || res.code === 'AGENT_REQUIRED')) {
          setAutoSyncState({ status: 'idle' });
          return;
        }
        setShowStatusBanner(true);
        setAutoSyncState({
          status: 'error',
          message: res.error || 'تعذر الاتصال بجهاز البصمة'
        });
      }
    } catch (err: unknown) {
      if (isBackground) {
        setAutoSyncState({ status: 'idle' });
        return;
      }
      setShowStatusBanner(true);
      setAutoSyncState({
        status: 'error',
        message: (err instanceof Error ? err.message : undefined) || 'حدث خطأ غير متوقع أثناء سحب البصمات'
      });
    }
  };

  // Desktop app only: pull on entering HR. On the website the agent sends the punches by itself.
  useEffect(() => {
    if (directZkSync) void executeSync(true);
  }, [refreshKey, directZkSync]);

  // Attendance alone (without full HR) keeps the people, shifts, punches and attendance cards.
  const payrollAllowed = subLoading || hasFeature('hr');
  const allTabs = [
    { id: 'attendance', label: 'سجل الحضور اليومي', icon: Clock, count: attendanceLogs.length > 0 ? undefined : 0 },
    { id: 'overtime', label: 'معالجة العمل الإضافي', icon: TrendingUp },
    { id: 'employees', label: 'دليل الموظفين', icon: Users, count: employees.length },
    { id: 'shifts', label: 'جداول العمل والورديات', icon: ArrowRightLeft, count: shifts.length },
    { id: 'transactions', label: 'السلفيات والخصومات', icon: DollarSign },
    { id: 'payroll', label: 'مسير الرواتب الشهري', icon: FileText, count: payrollRecords.length },
    { id: 'reports', label: 'التقارير وبطاقة الحضور', icon: Calendar },
    { id: 'hr_rules', label: 'قواعد الدوام والإضافي', icon: SlidersHorizontal },
    // Linking fingerprint devices is for the company admin only; the server refuses anyone else.
    ...(isAdmin ? [{ id: 'zk_settings', label: 'إعدادات البصمة', icon: Settings }] : []),
  ];
  const tabs = payrollAllowed ? allTabs : allTabs.filter((tab) => !PAYROLL_TABS.has(tab.id));
  const activeTab = tabs.some((tab) => tab.id === navParams.hrTab) ? (navParams.hrTab ?? 'attendance') : 'attendance';

  return (
    <PageContainer>
    <div className="space-y-4">
      {/* Auto-Sync Status Notification Banner */}
      {showStatusBanner && autoSyncState.status !== 'idle' && (
        <div
          role="status"
          className={`flex flex-col gap-2 rounded-card px-4 py-2.5 text-xs font-medium sm:flex-row sm:items-center sm:justify-between ${
            autoSyncState.status === 'syncing'
              ? 'bg-info-soft text-info-ink'
              : autoSyncState.status === 'success'
              ? 'bg-success-soft text-success-ink'
              : 'bg-warning-soft text-warning-ink'
          }`}
        >
          <div className="flex min-w-0 items-start gap-2.5 sm:items-center">
            {autoSyncState.status === 'syncing' && <RefreshCw className="h-4 w-4 shrink-0 animate-spin" aria-hidden />}
            {autoSyncState.status === 'success' && <CheckCircle2 className="h-4 w-4 shrink-0" aria-hidden />}
            {autoSyncState.status === 'error' && <AlertCircle className="h-4 w-4 shrink-0" aria-hidden />}

            <div className="flex flex-wrap items-center gap-2">
              <span className="font-bold">
                {autoSyncState.status === 'syncing' && 'جاري سحب وتحديث البصمات آلياً من الجهاز...'}
                {autoSyncState.status === 'success' && autoSyncState.message}
                {autoSyncState.status === 'error' && `تنبيه الاتصال بجهاز البصمة: ${autoSyncState.message}`}
              </span>

              {autoSyncState.time && (
                <Badge tone="neutral">
                  آخر سحب: <span className="font-mono tabular-nums">{autoSyncState.time}</span>
                </Badge>
              )}

              {autoSyncState.status === 'success' && (
                <Badge tone="success">
                  <ShieldCheck className="h-3.5 w-3.5" aria-hidden />
                  حركات البصمة فقط (دون المساس بالموظفين)
                </Badge>
              )}
            </div>
          </div>

          <div className="flex shrink-0 items-center gap-2 self-end sm:self-auto">
            {autoSyncState.status === 'error' && isAdmin && (
              <Button variant="secondary" size="sm" icon={Settings} onClick={() => setActiveTab('zk_settings')}>
                إعدادات البصمة
              </Button>
            )}

            <Button
              variant="secondary"
              size="sm"
              icon={RefreshCw}
              loading={isSyncing}
              onClick={() => void executeSync(false)}
              title="إعادة سحب البصمات يدوياً الآن"
            >
              {isSyncing ? 'جاري السحب...' : 'سحب الآن'}
            </Button>

            <IconButton icon={X} size="sm" label="إغلاق هذا الشريط" onClick={() => setShowStatusBanner(false)} />
          </div>
        </div>
      )}

      {/* Sub Tab Navigation */}
      <SubTabNav
        tabs={tabs}
        activeTab={activeTab}
        onChange={id => setActiveTab(id)}
        title="قسم الموارد البشرية"
        description="إدارة الحضور والانصراف، جداول العمل، السلفيات، ومسير الرواتب"
      />

      {/* Tab Contents */}
      {activeTab === 'attendance' && <AttendanceView />}
      {activeTab === 'overtime' && payrollAllowed && <OvertimeView />}
      {activeTab === 'employees' && <EmployeesView />}
      {activeTab === 'shifts' && <ShiftsView />}
      {activeTab === 'transactions' && payrollAllowed && <TransactionsView />}
      {activeTab === 'payroll' && payrollAllowed && <PayrollView />}
      {activeTab === 'reports' && <MonthlyReportView />}
      {activeTab === 'hr_rules' && <HRRulesView />}
      {activeTab === 'zk_settings' && <ZKSettingsView />}
    </div>
    </PageContainer>
  );
};
