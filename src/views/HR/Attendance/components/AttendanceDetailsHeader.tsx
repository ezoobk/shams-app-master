import React from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import type { HREmployee } from '../../../../types';
import { Badge } from '../../../../components/ui/Badge';
import { IconButton } from '../../../../components/ui/Button';

interface AttendanceDetailsTitleProps {
  viewingEmp: HREmployee;
  navCount: number;
  currentEmpNavIndex: number;
  onPrevEmployee: () => void;
  onNextEmployee: () => void;
}

/** Modal title: employee name between previous/next switchers, with the position counter. */
export const AttendanceDetailsTitle: React.FC<AttendanceDetailsTitleProps> = ({
  viewingEmp,
  navCount,
  currentEmpNavIndex,
  onPrevEmployee,
  onNextEmployee,
}) => (
  <span className="flex flex-wrap items-center gap-1.5">
    <IconButton
      icon={ChevronRight}
      size="sm"
      label="الموظف السابق (السهم الأيمن)"
      onClick={onPrevEmployee}
      disabled={navCount <= 1}
    />
    <span className="break-words">{viewingEmp.name}</span>
    {navCount > 1 && (
      <Badge tone="neutral" title="ترتيب الموظف في القائمة">
        <span className="font-mono tabular-nums">
          {currentEmpNavIndex + 1}/{navCount}
        </span>
      </Badge>
    )}
    <IconButton
      icon={ChevronLeft}
      size="sm"
      label="الموظف التالي (السهم الأيسر)"
      onClick={onNextEmployee}
      disabled={navCount <= 1}
    />
  </span>
);

/** Modal description: fingerprint link status, department, job title and the day being viewed. */
export const AttendanceDetailsMeta: React.FC<{ viewingEmp: HREmployee; selectedDate: string }> = ({
  viewingEmp,
  selectedDate,
}) => (
  <span className="flex flex-wrap items-center gap-2">
    {viewingEmp.isZkLinked === false ? (
      <Badge tone="info">غير مربوط بالبصمة</Badge>
    ) : viewingEmp.attendanceMode === 'overtime_only' ? (
      <Badge tone="warning">
        <span className="tabular-nums">بصمة #{viewingEmp.badgeNumber || viewingEmp.id} (إضافي فقط)</span>
      </Badge>
    ) : (
      <Badge tone="brand">
        <span className="font-mono tabular-nums">#{viewingEmp.badgeNumber || viewingEmp.id}</span>
      </Badge>
    )}
    <span>{viewingEmp.deptName || 'القسم العام'}</span>
    <span aria-hidden>•</span>
    <span>{viewingEmp.jobTitle || 'موظف'}</span>
    <span aria-hidden>•</span>
    <span className="font-bold text-ink">
      {new Date(selectedDate + 'T00:00:00').toLocaleDateString('ar-LY', {
        weekday: 'long',
        year: 'numeric',
        month: 'long',
        day: 'numeric',
      })}
    </span>
  </span>
);
