import React from 'react';
import {
  ArrowRightLeft,
  Calendar,
  ChevronLeft,
  Clock,
  DollarSign,
  FileText,
  Settings,
  UserCheck,
  Users,
  UserX,
} from 'lucide-react';
import { useAuth } from '../../../context/AuthContext';
import { Card, CardHeader } from '../../../components/ui/Card';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { DashboardMetricBox } from './DashboardMetricBox';
import type { DashboardAttendanceTodayStats } from '../types';

export interface DashboardHRCardProps {
  activeEmployeesCount: number;
  employeesCount: number;
  shiftsCount: number;
  transactionsCount: number;
  todayStats: DashboardAttendanceTodayStats;
  canViewHRShortcuts: boolean;
  hasPermission: (resource: string, action: string) => boolean;
  onGoToHR: (tab?: string) => void;
  onGoToAttendance: (statusFilter?: string) => void;
}

export const DashboardHRCard: React.FC<DashboardHRCardProps> = ({
  activeEmployeesCount,
  employeesCount,
  shiftsCount,
  transactionsCount,
  todayStats,
  canViewHRShortcuts,
  hasPermission,
  onGoToHR,
  onGoToAttendance,
}) => {
  const canViewHR = hasPermission('hr', 'view');
  const { currentUser } = useAuth();
  const canSetUpFingerprint = currentUser?.role === 'admin' || currentUser?.role === 'super_admin';
  return (
    <Card as="section">
      <CardHeader
        icon={UserCheck}
        title="الموارد البشرية"
        description="الحضور والانصراف، الموظفون، السلفيات ومسير الرواتب"
        actions={
          canViewHR ? (
            <Button variant="secondary" size="sm" icon={UserCheck} iconEnd={ChevronLeft} onClick={() => onGoToHR('attendance')}>
              قسم الموارد البشرية
            </Button>
          ) : undefined
        }
      />

      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        <DashboardMetricBox label="الموظفون النشطون" value={activeEmployeesCount} unit={`من ${employeesCount}`} icon={Users} />
        <DashboardMetricBox
          label="حضور اليوم"
          value={todayStats.present}
          unit="حاضر"
          icon={Clock}
          tone="success"
          onClick={() => onGoToAttendance('present')}
          title="عرض الحاضرين اليوم"
        />
        <DashboardMetricBox
          label="غياب اليوم"
          value={todayStats.absent}
          unit="غائب"
          icon={UserX}
          tone={todayStats.absent > 0 ? 'danger' : 'ink'}
          onClick={() => onGoToAttendance('absent')}
          title="عرض الغائبين اليوم"
        />
        <DashboardMetricBox label="الورديات" value={shiftsCount} unit="وردية" icon={ArrowRightLeft} />
        <DashboardMetricBox
          label="السلفيات والعمليات"
          value={transactionsCount}
          unit="حركة"
          icon={DollarSign}
          className="col-span-2 sm:col-span-1"
        />
      </div>

      {canViewHRShortcuts && (
        <div className="mt-4 pt-4 border-t border-border-subtle flex flex-wrap items-center gap-2">
          <span className="text-xs text-ink-muted me-1">اختصارات:</span>
          <Button variant="secondary" size="sm" icon={Clock} onClick={() => onGoToAttendance()}>
            الحضور اليومي
          </Button>
          <Button variant="secondary" size="sm" icon={UserX} onClick={() => onGoToAttendance('absent')}>
            الغياب اليومي
            {todayStats.absent > 0 && <Badge tone="danger">{todayStats.absent}</Badge>}
          </Button>
          {canViewHR && (
            <Button variant="secondary" size="sm" icon={Users} onClick={() => onGoToHR('employees')}>
              دليل الموظفين
            </Button>
          )}
          {canViewHR && (
            <Button variant="secondary" size="sm" icon={DollarSign} onClick={() => onGoToHR('transactions')}>
              السلفيات والخصومات
            </Button>
          )}
          {hasPermission('hr', 'payroll') && (
            <Button variant="secondary" size="sm" icon={FileText} onClick={() => onGoToHR('payroll')}>
              مسير الرواتب
            </Button>
          )}
          {canViewHR && (
            <Button variant="secondary" size="sm" icon={Calendar} onClick={() => onGoToHR('reports')}>
              التقارير وبطاقة الحضور
            </Button>
          )}
          {canSetUpFingerprint && (
            <Button variant="secondary" size="sm" icon={Settings} onClick={() => onGoToHR('zk_settings')}>
              إعدادات البصمة
            </Button>
          )}
        </div>
      )}
    </Card>
  );
};
