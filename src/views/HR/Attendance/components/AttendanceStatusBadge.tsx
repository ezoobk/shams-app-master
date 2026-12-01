import React from 'react';
import type { HRDayAttendanceAnalysis } from '../../../../types';

/** Renders status pill badge identically across Table and Cards views. */
export const AttendanceStatusBadge: React.FC<{ row: HRDayAttendanceAnalysis }> = ({ row }) => {
  switch (row.status) {
    case 'present':
      return (
        <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-100 text-emerald-800 whitespace-nowrap">
          حاضر
        </span>
      );
    case 'late':
      return (
        <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-800 whitespace-nowrap">
          متأخر
        </span>
      );
    case 'single_punch':
      return (
        <span
          className="px-2.5 py-1 rounded-full text-xs font-bold bg-amber-100 text-amber-900 border border-amber-300 whitespace-nowrap tabular-nums"
          title="بصمة ناقصة - يطبق خصم تأخير حتى تتم التعبئة السريعة"
        >
          بصمة ناقصة {(row.missingPunchPenaltyMinutes || 0) > 0 && `(-${(row.missingPunchPenaltyMinutes || 0) / 60}س)`}
        </span>
      );
    case 'leave':
      return (
        <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-purple-100 text-purple-800 whitespace-nowrap">
          إجازة
        </span>
      );
    case 'weekend':
      return (
        <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-slate-100 text-slate-500 whitespace-nowrap">
          عطلة
        </span>
      );
    case 'absent':
    default:
      return (
        <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-red-100 text-red-800 whitespace-nowrap">
          غائب
        </span>
      );
  }
};

/** Renders late / missing punch penalty / early exit badges cleanly. */
export const AttendancePenaltyBadges: React.FC<{ row: HRDayAttendanceAnalysis }> = ({ row }) => {
  if ((row.lateMinutes || 0) <= 0 && (row.earlyMinutes || 0) <= 0) {
    return <span className="text-slate-300">-</span>;
  }

  return (
    <div className="flex flex-col items-center gap-0.5">
      {(row.missingPunchPenaltyMinutes || 0) > 0 ? (
        <span
          className="inline-block px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-800 font-mono tabular-nums"
          title={`خصم عدم وجود البصمة (${(row.missingPunchPenaltyMinutes || 0) / 60} ساعة)`}
        >
          خصم بصمة: {(row.missingPunchPenaltyMinutes || 0) / 60}س
          {(row.lateMinutes - (row.missingPunchPenaltyMinutes || 0)) > 0 &&
            ` (+${row.lateMinutes - (row.missingPunchPenaltyMinutes || 0)}د)`}
        </span>
      ) : (
        (row.lateMinutes || 0) > 0 && (
          <span
            className="inline-block px-2 py-0.5 rounded-full text-[11px] font-bold bg-amber-100 text-amber-800 font-mono tabular-nums"
            title="دقائق التأخير الصباحي"
          >
            تأخير: {row.lateMinutes} د
          </span>
        )
      )}
      {(row.earlyMinutes || 0) > 0 && (
        <span
          className="inline-block px-2 py-0.5 rounded-full text-[11px] font-bold bg-orange-100 text-orange-800 font-mono tabular-nums"
          title="دقائق الخروج المبكر"
        >
          خروج: {row.earlyMinutes} د
        </span>
      )}
    </div>
  );
};
