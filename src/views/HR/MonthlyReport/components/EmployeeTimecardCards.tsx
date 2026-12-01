import React from 'react';
import { Pencil, Plus, RotateCcw, Sparkles, UserCheck, UserX } from 'lucide-react';
import type { HRMonthAttendanceAnalysis, HRShift } from '../../../../types';
import type { SlotKey } from '../types';

interface EmployeeTimecardCardsProps {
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

/** Mobile-first day-by-day timecard cards preserving every slot punch button and day action. */
export const EmployeeTimecardCards: React.FC<EmployeeTimecardCardsProps> = ({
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
}) => (
  <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
    {timecardData.dailyDetails.map((day, idx) => {
      const dayName = new Date(day.date + 'T00:00:00').toLocaleDateString('ar-LY', {
        weekday: 'long',
      });
      const isManualModified = manualModifiedDatesSet.has(day.date);

      const mIn = day.morningIn || (day.firstIn && !day.eveningIn ? day.firstIn : null);
      const mOut = day.morningOut;
      const eIn = day.eveningIn;
      const eOut =
        day.eveningOut ||
        (day.lastOut && day.lastOut !== day.morningIn && day.lastOut !== day.morningOut
          ? day.lastOut
          : null);

      const hasMissing =
        hasCreatePermission &&
        day.status !== 'weekend' &&
        day.status !== 'leave' &&
        (day.workedHours === 0 ||
          day.status === 'absent' ||
          day.status === 'single_punch' ||
          !day.morningIn ||
          !day.morningOut ||
          (Boolean(day.shift?.isSplitShift || (day.shifts && day.shifts.length > 1)) &&
            (!day.eveningIn || !day.eveningOut)));

      const cardBg =
        day.status === 'weekend'
          ? 'bg-slate-50/70 border-slate-200'
          : day.status === 'absent'
            ? 'bg-red-50/40 border-red-200'
            : 'bg-white border-slate-200';

      const renderSlotButton = (
        label: string,
        timeVal: string | null | undefined,
        slotKey: SlotKey,
        filledClass: string,
      ) => (
        <div className="rounded-lg bg-slate-50/90 border border-slate-100 p-2 flex flex-col items-center justify-center gap-1">
          <span className="text-[10px] font-bold text-slate-500">{label}</span>
          {timeVal ? (
            <button
              type="button"
              onClick={() => onOpenDayModal(day.date)}
              className={`min-h-[30px] inline-flex items-center gap-1 px-2 py-0.5 rounded text-xs font-mono tabular-nums font-bold border transition-colors cursor-pointer ${filledClass}`}
            >
              <span>{timeVal}</span>
              <Pencil className="w-2.5 h-2.5 opacity-70" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onDirectCellPunch(day.date, slotKey, day.shift, day.shifts)}
              disabled={punchingCell === `${day.date}_${slotKey}`}
              className="min-h-[30px] inline-flex items-center gap-1 text-slate-400 hover:text-blue-700 hover:bg-blue-50 px-2 py-0.5 rounded text-xs font-mono tabular-nums transition-colors border border-dashed border-slate-200 disabled:opacity-50 cursor-pointer"
              title={`تسجيل (${getSlotScheduledTime(slotKey, day.shift, day.shifts)})`}
            >
              <span>--:--</span>
              <Plus className="w-3 h-3" />
            </button>
          )}
        </div>
      );

      return (
        <div key={day.date} className={`rounded-2xl border p-3.5 shadow-xs space-y-3 ${cardBg}`}>
          {/* Day Header */}
          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-2 flex-wrap">
                <span className="text-[11px] font-mono tabular-nums font-bold text-slate-400">#{idx + 1}</span>
                <span className="font-bold text-slate-800 text-sm">{dayName}</span>
                <span className="font-mono tabular-nums text-xs text-slate-500">{day.date}</span>
              </div>
              <div className="text-[11px] text-slate-500 mt-0.5">{day.shift.name}</div>
            </div>

            <div className="text-xs font-bold shrink-0">
              {day.status === 'present' && <span className="text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">حاضر</span>}
              {day.status === 'late' && <span className="text-amber-700 bg-amber-50 px-2 py-0.5 rounded-full">متأخر</span>}
              {day.status === 'single_punch' && (
                <span className="text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full border border-amber-300 tabular-nums">
                  بصمة ناقصة{' '}
                  {(day.missingPunchPenaltyMinutes || 0) > 0 &&
                    `(-${(day.missingPunchPenaltyMinutes || 0) / 60}س)`}
                </span>
              )}
              {day.status === 'leave' && <span className="text-purple-700 bg-purple-50 px-2 py-0.5 rounded-full">إجازة</span>}
              {day.status === 'weekend' && <span className="text-slate-500 bg-slate-100 px-2 py-0.5 rounded-full">عطلة</span>}
              {day.status === 'absent' && <span className="text-red-700 bg-red-100 px-2 py-0.5 rounded-full">غائب</span>}
            </div>
          </div>

          {/* 4 Slot Interactive Punch Cells */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            {renderSlotButton('دخول ص (1)', mIn, 'p1_in', 'text-emerald-700 bg-emerald-50 border-emerald-200/70')}
            {renderSlotButton('خروج ص (1)', mOut, 'p1_out', 'text-slate-700 bg-slate-100 border-slate-200')}
            {renderSlotButton('دخول م (2)', eIn, 'p2_in', 'text-purple-700 bg-purple-50 border-purple-200/70')}
            {renderSlotButton('خروج م (2)', eOut, 'p2_out', 'text-blue-700 bg-blue-50 border-blue-200/70')}
          </div>

          {/* Worked / Penalty / Overtime Row */}
          <div className="grid grid-cols-3 gap-2 text-center text-xs bg-white/80 rounded-xl p-2 border border-slate-100 font-mono tabular-nums">
            <div>
              <div className="text-[10px] font-sans text-slate-500">ساعات العمل</div>
              <div className="font-bold text-slate-800 mt-0.5">{day.workedHours > 0 ? `${day.workedHours} س` : '-'}</div>
            </div>
            <div className="border-x border-slate-200/80 px-1">
              <div className="text-[10px] font-sans text-slate-500">التأخير والخروج</div>
              <div className="mt-0.5 flex flex-col items-center gap-0.5 text-[10px] font-bold">
                {(day.lateMinutes || 0) > 0 || (day.earlyMinutes || 0) > 0 ? (
                  <>
                    {(day.missingPunchPenaltyMinutes || 0) > 0 ? (
                      <span className="text-rose-800 bg-rose-100 px-1.5 py-0.5 rounded">
                        خصم بصمة: {(day.missingPunchPenaltyMinutes || 0) / 60}س
                        {day.lateMinutes - (day.missingPunchPenaltyMinutes || 0) > 0 &&
                          ` (+${day.lateMinutes - (day.missingPunchPenaltyMinutes || 0)}د)`}
                      </span>
                    ) : (
                      (day.lateMinutes || 0) > 0 && (
                        <span className="text-amber-800 bg-amber-100 px-1.5 py-0.5 rounded">تأخير: {day.lateMinutes} د</span>
                      )
                    )}
                    {(day.earlyMinutes || 0) > 0 && (
                      <span className="text-orange-800 bg-orange-100 px-1.5 py-0.5 rounded">خروج: {day.earlyMinutes} د</span>
                    )}
                  </>
                ) : (
                  <span className="text-slate-300">-</span>
                )}
              </div>
            </div>
            <div>
              <div className="text-[10px] font-sans text-slate-500">الإضافي</div>
              <div className="font-bold mt-0.5">
                {day.overtimeHours > 0 ? (
                  <span className="text-purple-800 bg-purple-100 px-1.5 py-0.5 rounded">+{day.overtimeHours} س</span>
                ) : (
                  <span className="text-slate-300">-</span>
                )}
              </div>
            </div>
          </div>

          {day.notes && (
            <div className="text-[11px] text-slate-500 bg-slate-50 rounded-lg px-2.5 py-1.5 border border-slate-100 break-words">
              {day.notes}
            </div>
          )}

          {/* Day Actions */}
          <div className="pt-2 border-t border-slate-200/70 flex items-center justify-end gap-1.5 flex-wrap">
            <button
              type="button"
              onClick={() => onOpenDayModal(day.date)}
              className="min-h-[36px] px-2.5 py-1 bg-white hover:bg-blue-50 text-slate-600 hover:text-blue-600 rounded-lg border border-slate-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
              title="تعديل وتعبئة بصمات هذا اليوم"
            >
              <Pencil className="w-3.5 h-3.5" />
              <span>تعديل</span>
            </button>

            {hasMissing && (
              <button
                type="button"
                onClick={() => onFillAllMissingForDay(day.date)}
                className="min-h-[36px] px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-lg border border-emerald-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                title="تعبئة سريعة لكافة البصمات الناقصة لهذا اليوم وفق الوردية"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>تعبئة</span>
              </button>
            )}

            {hasCreatePermission && (
              day.status === 'absent' ? (
                <button
                  type="button"
                  onClick={() => onQuickToggleAttendanceForDay(day.date, 'absent')}
                  className="min-h-[36px] px-2.5 py-1 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-lg border border-emerald-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  title="تسجيل حضور اليوم (يدوي)"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>حضور</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onQuickToggleAttendanceForDay(day.date, 'present')}
                  className="min-h-[36px] px-2.5 py-1 bg-red-50 hover:bg-red-100 text-red-700 rounded-lg border border-red-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                  title="تسجيل غياب اليوم (يدوي)"
                >
                  <UserX className="w-3.5 h-3.5" />
                  <span>غياب</span>
                </button>
              )
            )}

            {isManualModified && (
              <button
                type="button"
                onClick={() => onResetManualDay(day.date)}
                className="min-h-[36px] px-2.5 py-1 bg-white hover:bg-slate-100 text-slate-500 hover:text-slate-800 rounded-lg border border-slate-200 text-xs font-bold inline-flex items-center gap-1 cursor-pointer"
                title="إعادة ضبط إلى الوضع الافتراضي لليوم (إلغاء التعديل اليدوي)"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>ضبط</span>
              </button>
            )}
          </div>
        </div>
      );
    })}
  </div>
);
