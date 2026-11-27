import React from 'react';
import { Pencil, Plus, Sparkles, UserCheck, UserX, RotateCcw } from 'lucide-react';
import type {
  HRMonthAttendanceAnalysis,
  HRShift,
} from '../../../../types';
import type { SlotKey } from '../types';

export interface EmployeeTimecardTableProps {
  timecardData: HRMonthAttendanceAnalysis;
  manualModifiedDatesSet: Set<string>;
  punchingCell: string | null;
  hasCreatePermission: boolean;
  onOpenDayModal: (date: string) => void;
  onDirectCellPunch: (
    dateStr: string,
    slotKey: SlotKey,
    dayShift?: HRShift,
    dayShifts?: HRShift[]
  ) => void;
  onFillAllMissingForDay: (date: string) => void;
  onQuickToggleAttendanceForDay: (date: string, currentStatus: string) => void;
  onResetManualDay: (date: string) => void;
  getSlotScheduledTime: (
    slotKey: SlotKey,
    dayShift?: HRShift,
    dayShifts?: HRShift[]
  ) => string;
}

export const EmployeeTimecardTable: React.FC<EmployeeTimecardTableProps> = ({
  timecardData,
  manualModifiedDatesSet,
  punchingCell,
  hasCreatePermission,
  onOpenDayModal,
  onDirectCellPunch,
  onFillAllMissingForDay,
  onQuickToggleAttendanceForDay,
  onResetManualDay,
  getSlotScheduledTime,
}) => {
  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
      <div className="overflow-x-auto w-full">
        <table className="w-full text-start text-xs">
          <thead className="bg-slate-50/80 text-slate-600 border-b border-slate-200 font-bold uppercase tracking-wider">
            <tr>
              <th className="p-3 w-10 text-center">اليوم</th>
              <th className="p-3">التاريخ</th>
              <th className="p-3">يوم الأسبوع</th>
              <th className="p-3">الوردية</th>
              <th className="p-2.5 text-center">دخول ص (1)</th>
              <th className="p-2.5 text-center">خروج ص (1)</th>
              <th className="p-2.5 text-center">دخول م (2)</th>
              <th className="p-2.5 text-center">خروج م (2)</th>
              <th className="p-3 text-center">ساعات العمل</th>
              <th className="p-3 text-center">التأخير والخروج</th>
              <th className="p-3 text-center">الإضافي</th>
              <th className="p-3 text-center">الحالة</th>
              <th className="p-3 text-center w-28">إجراءات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {timecardData.dailyDetails.map((day, idx) => {
              const dayName = new Date(day.date + 'T00:00:00').toLocaleDateString('ar-LY', {
                weekday: 'long',
              });
              const isManualModified = manualModifiedDatesSet.has(day.date);

              return (
                <tr
                  key={day.date}
                  className={`transition-colors ${
                    day.status === 'weekend'
                      ? 'bg-slate-50/50'
                      : day.status === 'absent'
                        ? 'bg-red-50/30'
                        : 'hover:bg-slate-50'
                  }`}
                >
                  <td className="p-2.5 text-center font-mono font-bold text-slate-500">{idx + 1}</td>
                  <td className="p-2.5 font-mono text-slate-800">{day.date}</td>
                  <td className="p-2.5 font-bold text-slate-700">{dayName}</td>
                  <td className="p-2.5 text-slate-600">{day.shift.name}</td>

                  {/* دخول ص (1) */}
                  <td className="p-2.5 text-center font-mono font-bold">
                    {day.morningIn || (day.firstIn && !day.eveningIn ? day.firstIn : null) ? (
                      <button
                        onClick={() => onOpenDayModal(day.date)}
                        className="group inline-flex items-center gap-1 text-emerald-700 bg-emerald-50 hover:bg-emerald-100 hover:shadow-2xs px-2 py-0.5 rounded text-xs font-mono transition-all border border-emerald-200/60"
                        title="انقر لتعديل وقت الدخول الصباحي (فتح نافذة التفاصيل)"
                      >
                        <span>{day.morningIn || day.firstIn}</span>
                        <Pencil className="w-2.5 h-2.5 text-emerald-600 opacity-0 group-hover:opacity-100 transition-opacity" />
                      </button>
                    ) : (
                      <button
                        onClick={() => onDirectCellPunch(day.date, 'p1_in', day.shift, day.shifts)}
                        disabled={punchingCell === `${day.date}_p1_in`}
                        className="group inline-flex items-center gap-1 text-slate-400 hover:text-emerald-700 hover:bg-emerald-50 px-1.5 py-0.5 rounded text-xs font-mono transition-colors border border-transparent hover:border-emerald-200 disabled:opacity-50"
                        title={`انقر لتسجيل دخول ص (1) مباشرة (${getSlotScheduledTime('p1_in', day.shift, day.shifts)})`}
                      >
                        <span>--:--</span>
                        <Plus className="w-2.5 h-2.5 text-emerald-500 opacity-0 group-hover:opacity-100 transition-opacity" />
                      </button>
                    )}
                  </td>

                  {/* خروج ص (1) */}
                  <td className="p-2.5 text-center font-mono font-bold">
                    {day.morningOut ? (
                      <button
                        onClick={() => onOpenDayModal(day.date)}
                        className="group inline-flex items-center gap-1 text-slate-700 bg-slate-100 hover:bg-slate-200 hover:shadow-2xs px-2 py-0.5 rounded text-xs font-mono transition-all border border-slate-200"
                        title="انقر لتعديل وقت الخروج الصباحي (فتح نافذة التفاصيل)"
                      >
                        <span>{day.morningOut}</span>
                        <Pencil className="w-2.5 h-2.5 text-slate-500 opacity-0 group-hover:opacity-100 transition-opacity" />
                      </button>
                    ) : (
                      <button
                        onClick={() => onDirectCellPunch(day.date, 'p1_out', day.shift, day.shifts)}
                        disabled={punchingCell === `${day.date}_p1_out`}
                        className="group inline-flex items-center gap-1 text-slate-400 hover:text-blue-700 hover:bg-blue-50 px-1.5 py-0.5 rounded text-xs font-mono transition-colors border border-transparent hover:border-blue-200 disabled:opacity-50"
                        title={`انقر لتسجيل خروج ص (1) مباشرة (${getSlotScheduledTime('p1_out', day.shift, day.shifts)})`}
                      >
                        <span>--:--</span>
                        <Plus className="w-2.5 h-2.5 text-blue-500 opacity-0 group-hover:opacity-100 transition-opacity" />
                      </button>
                    )}
                  </td>

                  {/* دخول م (2) */}
                  <td className="p-2.5 text-center font-mono font-bold">
                    {day.eveningIn ? (
                      <button
                        onClick={() => onOpenDayModal(day.date)}
                        className="group inline-flex items-center gap-1 text-purple-700 bg-purple-50 hover:bg-purple-100 hover:shadow-2xs px-2 py-0.5 rounded text-xs font-mono transition-all border border-purple-200/60"
                        title="انقر لتعديل وقت الدخول المسائي (فتح نافذة التفاصيل)"
                      >
                        <span>{day.eveningIn}</span>
                        <Pencil className="w-2.5 h-2.5 text-purple-600 opacity-0 group-hover:opacity-100 transition-opacity" />
                      </button>
                    ) : (
                      <button
                        onClick={() => onDirectCellPunch(day.date, 'p2_in', day.shift, day.shifts)}
                        disabled={punchingCell === `${day.date}_p2_in`}
                        className="group inline-flex items-center gap-1 text-slate-400 hover:text-purple-700 hover:bg-purple-50 px-1.5 py-0.5 rounded text-xs font-mono transition-colors border border-transparent hover:border-purple-200 disabled:opacity-50"
                        title={`انقر لتسجيل دخول م (2) مباشرة (${getSlotScheduledTime('p2_in', day.shift, day.shifts)})`}
                      >
                        <span>--:--</span>
                        <Plus className="w-2.5 h-2.5 text-purple-500 opacity-0 group-hover:opacity-100 transition-opacity" />
                      </button>
                    )}
                  </td>

                  {/* خروج م (2) */}
                  <td className="p-2.5 text-center font-mono font-bold">
                    {day.eveningOut || (day.lastOut && day.lastOut !== day.morningIn && day.lastOut !== day.morningOut ? day.lastOut : null) ? (
                      <button
                        onClick={() => onOpenDayModal(day.date)}
                        className="group inline-flex items-center gap-1 text-blue-700 bg-blue-50 hover:bg-blue-100 hover:shadow-2xs px-2 py-0.5 rounded text-xs font-mono transition-all border border-blue-200/60"
                        title="انقر لتعديل وقت الخروج المسائي (فتح نافذة التفاصيل)"
                      >
                        <span>{day.eveningOut || day.lastOut}</span>
                        <Pencil className="w-2.5 h-2.5 text-blue-600 opacity-0 group-hover:opacity-100 transition-opacity" />
                      </button>
                    ) : (
                      <button
                        onClick={() => onDirectCellPunch(day.date, 'p2_out', day.shift, day.shifts)}
                        disabled={punchingCell === `${day.date}_p2_out`}
                        className="group inline-flex items-center gap-1 text-slate-400 hover:text-blue-700 hover:bg-blue-50 px-1.5 py-0.5 rounded text-xs font-mono transition-colors border border-transparent hover:border-blue-200 disabled:opacity-50"
                        title={`انقر لتسجيل خروج م (2) مباشرة (${getSlotScheduledTime('p2_out', day.shift, day.shifts)})`}
                      >
                        <span>--:--</span>
                        <Plus className="w-2.5 h-2.5 text-blue-500 opacity-0 group-hover:opacity-100 transition-opacity" />
                      </button>
                    )}
                  </td>

                  <td className="p-2.5 text-center font-mono font-bold">
                    {day.workedHours > 0 ? `${day.workedHours} س` : '-'}
                  </td>

                  <td className="p-2.5 text-center font-mono">
                    {(day.lateMinutes || 0) > 0 || (day.earlyMinutes || 0) > 0 ? (
                      <div className="flex flex-col items-center gap-0.5">
                        {(day.missingPunchPenaltyMinutes || 0) > 0 ? (
                          <span
                            className="text-rose-800 font-bold bg-rose-100 px-1.5 py-0.5 rounded text-[11px]"
                            title={`خصم عدم وجود البصمة (${(day.missingPunchPenaltyMinutes || 0) / 60} ساعة)`}
                          >
                            خصم بصمة: {(day.missingPunchPenaltyMinutes || 0) / 60}س
                            {day.lateMinutes - (day.missingPunchPenaltyMinutes || 0) > 0 &&
                              ` (+${day.lateMinutes - (day.missingPunchPenaltyMinutes || 0)}د)`}
                          </span>
                        ) : (
                          (day.lateMinutes || 0) > 0 && (
                            <span
                              className="text-amber-800 font-bold bg-amber-100 px-1.5 py-0.5 rounded text-[11px]"
                              title="تأخير صباحي"
                            >
                              تأخير: {day.lateMinutes} د
                            </span>
                          )
                        )}
                        {(day.earlyMinutes || 0) > 0 && (
                          <span
                            className="text-orange-800 font-bold bg-orange-100 px-1.5 py-0.5 rounded text-[11px]"
                            title="خروج مبكر"
                          >
                            خروج: {day.earlyMinutes} د
                          </span>
                        )}
                      </div>
                    ) : (
                      <span className="text-slate-300">-</span>
                    )}
                  </td>

                  <td className="p-2.5 text-center font-mono font-bold">
                    {day.overtimeHours > 0 ? (
                      <span className="text-purple-800 bg-purple-100 px-1.5 py-0.5 rounded">
                        +{day.overtimeHours} س
                      </span>
                    ) : (
                      <span className="text-slate-300">-</span>
                    )}
                  </td>

                  <td className="p-2.5 text-center">
                    {day.status === 'present' && <span className="text-emerald-700 font-bold">حاضر</span>}
                    {day.status === 'late' && <span className="text-amber-700 font-bold">متأخر</span>}
                    {day.status === 'single_punch' && (
                      <span className="text-amber-800 font-bold bg-amber-100 px-2 py-0.5 rounded text-xs border border-amber-300">
                        بصمة ناقصة{' '}
                        {(day.missingPunchPenaltyMinutes || 0) > 0 &&
                          `(-${(day.missingPunchPenaltyMinutes || 0) / 60}س)`}
                      </span>
                    )}
                    {day.status === 'leave' && <span className="text-purple-700 font-bold">إجازة</span>}
                    {day.status === 'weekend' && <span className="text-slate-400 font-bold">عطلة</span>}
                    {day.status === 'absent' && <span className="text-red-600 font-bold">غائب</span>}
                  </td>

                  {/* الإجراءات */}
                  <td className="p-2 text-center">
                    <div className="flex items-center justify-center gap-1">
                      {/* Open Day Punch Modal */}
                      <button
                        onClick={() => onOpenDayModal(day.date)}
                        className="p-1.5 hover:bg-blue-50 text-slate-500 hover:text-blue-600 rounded-lg transition-colors border border-transparent hover:border-blue-200"
                        title="تعديل وتعبئة بصمات هذا اليوم"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>

                      {/* Quick Fill Button if not weekend/leave and has missing punches or absent */}
                      {hasCreatePermission &&
                        day.status !== 'weekend' &&
                        day.status !== 'leave' &&
                        (day.workedHours === 0 ||
                          day.status === 'absent' ||
                          day.status === 'single_punch' ||
                          !day.morningIn ||
                          !day.morningOut ||
                          (Boolean(day.shift?.isSplitShift || (day.shifts && day.shifts.length > 1)) &&
                            (!day.eveningIn || !day.eveningOut))) && (
                          <button
                            onClick={() => onFillAllMissingForDay(day.date)}
                            className="p-1.5 hover:bg-emerald-50 text-emerald-600 rounded-lg transition-colors border border-emerald-200"
                            title="تعبئة سريعة لكافة البصمات الناقصة لهذا اليوم وفق الوردية"
                          >
                            <Sparkles className="w-3.5 h-3.5" />
                          </button>
                        )}

                      {/* Quick Toggle Absence / Presence */}
                      {hasCreatePermission && (
                        <>
                          {day.status === 'absent' ? (
                            <button
                              onClick={() => onQuickToggleAttendanceForDay(day.date, 'absent')}
                              className="p-1.5 hover:bg-emerald-50 text-emerald-600 rounded-lg transition-colors border border-emerald-200"
                              title="تسجيل حضور اليوم (يدوي)"
                            >
                              <UserCheck className="w-3.5 h-3.5" />
                            </button>
                          ) : (
                            <button
                              onClick={() => onQuickToggleAttendanceForDay(day.date, 'present')}
                              className="p-1.5 hover:bg-red-50 text-red-600 rounded-lg transition-colors border border-red-200"
                              title="تسجيل غياب اليوم (يدوي)"
                            >
                              <UserX className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </>
                      )}

                      {/* Reset Button if manual action on this day */}
                      {isManualModified && (
                        <button
                          onClick={() => onResetManualDay(day.date)}
                          className="p-1.5 hover:bg-slate-100 text-slate-400 hover:text-slate-700 rounded-lg transition-colors"
                          title="إعادة ضبط إلى الوضع الافتراضي لليوم (إلغاء التعديل اليدوي)"
                        >
                          <RotateCcw className="w-3 h-3" />
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
};
