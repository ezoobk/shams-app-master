import React from 'react';
import { CalendarDays, Users } from 'lucide-react';
import type { EmployeeMonthlySummary } from '../types';
import { Card } from '../../../../components/ui/Card';
import { Badge } from '../../../../components/ui/Badge';
import { Button } from '../../../../components/ui/Button';
import { EmptyState } from '../../../../components/ui/EmptyState';
import { AbsentDays, LateEarly, ReportEmployeeMeta } from './MonthlyReportBadges';

interface MonthlyMatrixCardsProps {
  filteredMatrix: EmployeeMonthlySummary[];
  onSelectEmployee: (empId: string) => void;
}

const Cell: React.FC<{ label: string; children: React.ReactNode; className?: string }> = ({
  label,
  children,
  className = 'text-ink',
}) => (
  <div>
    <div className="text-[10px] text-ink-muted">{label}</div>
    <div className={`mt-0.5 font-bold tabular-nums ${className}`}>{children}</div>
  </div>
);

/** Mobile-first cards view for monthly attendance summary per employee (Zero-Loss parity). */
export const MonthlyMatrixCards: React.FC<MonthlyMatrixCardsProps> = ({ filteredMatrix, onSelectEmployee }) => {
  if (filteredMatrix.length === 0) {
    return <EmptyState icon={Users} title="لا توجد سجلات موظفين مطابقة للبحث في هذا الشهر." />;
  }

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {filteredMatrix.map((item, idx) => (
        <Card as="article" key={item.employee.id} className="flex flex-col justify-between gap-3 !p-4">
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-[11px] font-bold tabular-nums text-ink-muted">#{idx + 1}</span>
                  <h4 className="break-words text-sm font-bold text-ink sm:text-base">{item.employee.name}</h4>
                </div>
                <ReportEmployeeMeta employee={item.employee} />
              </div>
              <Badge tone="neutral">{item.employee.deptName || 'عام'}</Badge>
            </div>

            <div className="grid grid-cols-4 gap-1.5 rounded-control bg-surface-muted p-2.5 text-center text-xs">
              <Cell label="المقررة">{item.stats.expectedDays} يوم</Cell>
              <Cell label="الحضور" className="text-success-ink">
                {item.stats.actualWorkDays} يوم
              </Cell>
              <Cell label="الغياب">
                <AbsentDays days={item.stats.absentDays} />
              </Cell>
              <Cell label="الإجازات">{item.stats.leaveDays > 0 ? `${item.stats.leaveDays} يوم` : '-'}</Cell>
            </div>

            <div className="grid grid-cols-3 gap-2 text-center text-xs">
              <div className="rounded-control bg-surface-muted p-2">
                <div className="text-[10px] text-ink-muted">التأخير والخروج</div>
                <div className="mt-0.5 text-[11px]">
                  <LateEarly late={item.stats.totalLateMinutes} early={item.stats.totalEarlyMinutes} />
                </div>
              </div>
              <div className="rounded-control bg-surface-muted p-2">
                <Cell label="الإضافي" className="text-info-ink">
                  {item.stats.totalOvertimeHours > 0 ? `+${item.stats.totalOvertimeHours} س` : '-'}
                </Cell>
              </div>
              <div className="rounded-control bg-surface-muted p-2">
                <Cell label="ساعات العمل">{item.stats.totalWorkedHours} س</Cell>
              </div>
            </div>
          </div>

          <Button variant="soft" icon={CalendarDays} fullWidth onClick={() => onSelectEmployee(item.employee.id)}>
            عرض البطاقة
          </Button>
        </Card>
      ))}
    </div>
  );
};
