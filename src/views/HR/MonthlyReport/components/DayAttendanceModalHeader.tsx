import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { HREmployee, HRMonthAttendanceAnalysis } from '../../../../types';
import { Badge } from '../../../../components/ui/Badge';
import { IconButton } from '../../../../components/ui/Button';

export interface DayAttendanceTitleProps {
  editingDayDate: string;
  currentDayIndex: number;
  employeeTimecardData: HRMonthAttendanceAnalysis | null;
  onPrevDay: () => void;
  onNextDay: () => void;
}

/** Modal title: the day being edited between previous/next day switchers, with the day counter. */
export const DayAttendanceTitle: React.FC<DayAttendanceTitleProps> = ({
  editingDayDate,
  currentDayIndex,
  employeeTimecardData,
  onPrevDay,
  onNextDay,
}) => (
  <span className="flex flex-wrap items-center gap-1.5">
    <IconButton
      icon={ChevronRight}
      size="sm"
      label="اليوم السابق (السهم الأيمن)"
      onClick={onPrevDay}
      disabled={currentDayIndex <= 0}
    />
    <span className="break-words">
      {new Date(editingDayDate + 'T00:00:00').toLocaleDateString('ar-LY', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      })}
    </span>
    {employeeTimecardData && (
      <Badge tone="neutral" title="اليوم في الشهر">
        <span dir="ltr" className="font-mono tabular-nums">
          {currentDayIndex + 1}/{employeeTimecardData.dailyDetails.length}
        </span>
      </Badge>
    )}
    <IconButton
      icon={ChevronLeft}
      size="sm"
      label="اليوم التالي (السهم الأيسر)"
      onClick={onNextDay}
      disabled={!employeeTimecardData || currentDayIndex >= employeeTimecardData.dailyDetails.length - 1}
    />
  </span>
);

/** Modal description: employee name, department, job title and fingerprint link. */
export const DayAttendanceMeta: React.FC<{ selectedEmployee: HREmployee }> = ({ selectedEmployee }) => (
  <span className="flex flex-wrap items-center gap-2">
    <Badge tone="brand">{selectedEmployee.name}</Badge>
    <span>{selectedEmployee.deptName || 'القسم العام'}</span>
    <span aria-hidden>•</span>
    <span>{selectedEmployee.jobTitle || 'موظف'}</span>
    <span aria-hidden>•</span>
    <span>
      {selectedEmployee.isZkLinked === false ? (
        'دوام غير مربوط'
      ) : (
        <>
          بصمة{' '}
          <span dir="ltr" className="font-mono">
            #{selectedEmployee.badgeNumber}
          </span>
          {selectedEmployee.attendanceMode === 'overtime_only' && ' (إضافي فقط)'}
        </>
      )}
    </span>
  </span>
);
