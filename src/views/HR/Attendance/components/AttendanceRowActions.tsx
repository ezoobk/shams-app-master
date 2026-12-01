import React from 'react';
import { Eye, RotateCcw, UserCheck, UserX } from 'lucide-react';
import type { HRDayAttendanceAnalysis, HREmployee } from '../../../../types';

interface AttendanceRowActionsProps {
  row: HRDayAttendanceAnalysis;
  canCreate: boolean;
  hasManualLogs: boolean;
  onQuickToggle: (emp: HREmployee, currentStatus: string) => void;
  onResetManualDay: (emp: HREmployee) => void;
  onViewDetails: (empId: string) => void;
  variant?: 'table' | 'card';
}

/** Shared permission-gated quick attendance actions rendered consistently across Table and Cards views. */
export const AttendanceRowActions: React.FC<AttendanceRowActionsProps> = ({
  row,
  canCreate,
  hasManualLogs,
  onQuickToggle,
  onResetManualDay,
  onViewDetails,
  variant = 'table',
}) => {
  const emp = row.employee;
  const isCard = variant === 'card';

  return (
    <div className={`flex items-center ${isCard ? 'justify-end flex-wrap gap-2' : 'justify-center gap-1'}`}>
      {canCreate && (
        <>
          {row.status === 'absent' ? (
            <button
              type="button"
              onClick={() => onQuickToggle(emp, 'absent')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg transition-colors border border-emerald-200 text-emerald-600 hover:bg-emerald-50 cursor-pointer ${
                isCard ? 'min-h-[38px] px-3 py-1.5 text-xs font-bold bg-emerald-50/40' : 'p-1.5'
              }`}
              title="تسجيل حضور اليوم (يدوي)"
            >
              <UserCheck className="w-4 h-4 shrink-0" />
              {isCard && <span>حضور يدوي</span>}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onQuickToggle(emp, 'present')}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg transition-colors border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer ${
                isCard ? 'min-h-[38px] px-3 py-1.5 text-xs font-bold bg-red-50/40' : 'p-1.5'
              }`}
              title="تسجيل غياب اليوم (يدوي)"
            >
              <UserX className="w-4 h-4 shrink-0" />
              {isCard && <span>تسجيل غياب</span>}
            </button>
          )}
          {hasManualLogs && (
            <button
              type="button"
              onClick={() => onResetManualDay(emp)}
              className={`inline-flex items-center justify-center gap-1.5 rounded-lg transition-colors text-slate-500 hover:text-slate-800 hover:bg-slate-100 cursor-pointer ${
                isCard ? 'min-h-[38px] px-2.5 py-1.5 text-xs font-bold border border-slate-200 bg-white' : 'p-1.5'
              }`}
              title="إعادة ضبط إلى الوضع الافتراضي لليوم (إلغاء التعديل اليدوي)"
            >
              <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              {isCard && <span>إعادة ضبط</span>}
            </button>
          )}
        </>
      )}
      <button
        type="button"
        onClick={() => onViewDetails(emp.id)}
        className={`inline-flex items-center justify-center gap-1.5 rounded-lg transition-colors text-slate-600 hover:text-blue-600 hover:bg-slate-100 cursor-pointer ${
          isCard ? 'min-h-[38px] px-3 py-1.5 text-xs font-bold border border-slate-200 bg-white' : 'p-1.5 text-slate-500'
        }`}
        title="عرض سجل البصمات وتعبئة الأوقات المطلوبة"
      >
        <Eye className="w-4 h-4 shrink-0" />
        {isCard && <span>البصمات</span>}
      </button>
    </div>
  );
};
