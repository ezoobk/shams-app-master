import React from 'react';
import { CalendarDays } from 'lucide-react';
import type { EmployeeMonthlySummary } from '../types';
import { Card } from '../../../../components/ui/Card';
import { Button } from '../../../../components/ui/Button';
import { AbsentDays, LateEarly, ReportEmployeeMeta } from './MonthlyReportBadges';

export interface MonthlyMatrixTableProps {
  filteredMatrix: EmployeeMonthlySummary[];
  onSelectEmployee: (empId: string) => void;
}

const TH = 'px-3 py-3 font-semibold';
const TD = 'px-3 py-3';

export const MonthlyMatrixTable: React.FC<MonthlyMatrixTableProps> = ({ filteredMatrix, onSelectEmployee }) => (
  <Card flush>
    <div className="relative w-full overflow-x-auto">
      <table className="w-full text-start text-sm">
        <thead className="border-b border-border-subtle bg-surface-muted text-xs text-ink-muted">
          <tr>
            <th scope="col" className={`${TH} w-10 text-center`}>
              #
            </th>
            <th scope="col" className={`${TH} text-start`}>
              الموظف
            </th>
            <th scope="col" className={`${TH} text-start`}>
              القسم
            </th>
            <th scope="col" className={`${TH} text-center`}>
              أيام الدوام المقررة
            </th>
            <th scope="col" className={`${TH} text-center`}>
              أيام الحضور الفعلية
            </th>
            <th scope="col" className={`${TH} text-center`}>
              أيام الغياب
            </th>
            <th scope="col" className={`${TH} text-center`}>
              الإجازات
            </th>
            <th scope="col" className={`${TH} text-center`}>
              التأخير والخروج
            </th>
            <th scope="col" className={`${TH} text-center`}>
              ساعات الإضافي
            </th>
            <th scope="col" className={`${TH} text-center`}>
              إجمالي ساعات العمل
            </th>
            <th scope="col" className={`${TH} text-center`}>
              <span className="sr-only">بطاقة الحضور</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border-subtle">
          {filteredMatrix.map((item, idx) => (
            <tr key={item.employee.id} className="transition-colors hover:bg-surface-muted/60">
              <td className={`${TD} text-center font-mono text-xs text-ink-muted`}>{idx + 1}</td>
              <td className={TD}>
                <div className="font-bold text-ink">{item.employee.name}</div>
                <ReportEmployeeMeta employee={item.employee} />
              </td>
              <td className={`${TD} text-xs text-ink`}>{item.employee.deptName || 'عام'}</td>
              <td className={`${TD} text-center font-bold tabular-nums text-ink`}>{item.stats.expectedDays} يوم</td>
              <td className={`${TD} text-center font-bold tabular-nums text-success-ink`}>
                {item.stats.actualWorkDays} يوم
              </td>
              <td className={`${TD} text-center font-bold tabular-nums`}>
                <AbsentDays days={item.stats.absentDays} />
              </td>
              <td className={`${TD} text-center tabular-nums text-ink`}>
                {item.stats.leaveDays > 0 ? `${item.stats.leaveDays} يوم` : <span className="text-ink-muted/60">-</span>}
              </td>
              <td className={`${TD} text-center text-xs`}>
                <LateEarly late={item.stats.totalLateMinutes} early={item.stats.totalEarlyMinutes} />
              </td>
              <td className={`${TD} text-center font-bold tabular-nums text-info-ink`}>
                {item.stats.totalOvertimeHours > 0 ? (
                  `+${item.stats.totalOvertimeHours} س`
                ) : (
                  <span className="text-ink-muted/60">-</span>
                )}
              </td>
              <td className={`${TD} text-center font-bold tabular-nums text-ink`}>{item.stats.totalWorkedHours} س</td>
              <td className={`${TD} text-center`}>
                <Button
                  variant="soft"
                  size="sm"
                  icon={CalendarDays}
                  onClick={() => onSelectEmployee(item.employee.id)}
                  aria-label={`عرض بطاقة حضور ${item.employee.name}`}
                  className="whitespace-nowrap"
                >
                  البطاقة
                </Button>
              </td>
            </tr>
          ))}
          {filteredMatrix.length === 0 && (
            <tr>
              <td colSpan={11} className="p-8 text-center text-sm text-ink-muted">
                لا توجد سجلات موظفين مطابقة للبحث في هذا الشهر.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  </Card>
);
