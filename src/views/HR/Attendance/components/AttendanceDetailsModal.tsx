import React from 'react';
import {
  AlertTriangle, Clock, RotateCcw, Sparkles, UserCheck, UserX,
} from 'lucide-react';
import type { HRAttendanceLog, HRDayAttendanceAnalysis, HREmployee } from '../../../../types';
import type { ViewingSlot } from '../types';
import { AttendanceDetailsHeader } from './AttendanceDetailsHeader';
import { AttendanceSlotCard } from './AttendanceSlotCard';
import { AttendanceRawLogsSection } from './AttendanceRawLogsSection';

interface AttendanceDetailsModalProps {
  viewingEmp: HREmployee | null;
  viewingRow: HRDayAttendanceAnalysis | null;
  selectedDate: string;
  viewingEmpLogs: HRAttendanceLog[];
  viewingSlots: ViewingSlot[];
  slotInputTimes: Record<string, string>;
  onSlotInputTimeChange: (slotId: string, time: string) => void;
  navCount: number;
  currentEmpNavIndex: number;
  onPrevEmployee: () => void;
  onNextEmployee: () => void;
  onClose: () => void;
  canCreate: boolean;
  hasManualLogsForDate: boolean;
  onQuickToggleAttendance: (emp: HREmployee, currentStatus: string) => void;
  onResetManualDay: (emp: HREmployee) => void;
  onFillAllMissingSlots: () => void;
  onQuickFillSlot: (slot: ViewingSlot, timeStr?: string) => void;
  onUndoSlotPunch: (logId: string) => void;
  inlineAddOpen: boolean;
  onToggleInlineAdd: () => void;
  inlineAddTime: string;
  onInlineTimeChange: (val: string) => void;
  inlineAddType: string;
  onInlineTypeChange: (val: string) => void;
  inlineAddNotes: string;
  onInlineNotesChange: (val: string) => void;
  onCustomAddPunch: () => void;
}

/** Comprehensive daily punch log, expected schedule slot filler, and quick action modal. */
export const AttendanceDetailsModal: React.FC<AttendanceDetailsModalProps> = ({
  viewingEmp,
  viewingRow,
  selectedDate,
  viewingEmpLogs,
  viewingSlots,
  slotInputTimes,
  onSlotInputTimeChange,
  navCount,
  currentEmpNavIndex,
  onPrevEmployee,
  onNextEmployee,
  onClose,
  canCreate,
  hasManualLogsForDate,
  onQuickToggleAttendance,
  onResetManualDay,
  onFillAllMissingSlots,
  onQuickFillSlot,
  onUndoSlotPunch,
  inlineAddOpen,
  onToggleInlineAdd,
  inlineAddTime,
  onInlineTimeChange,
  inlineAddType,
  onInlineTypeChange,
  inlineAddNotes,
  onInlineNotesChange,
  onCustomAddPunch,
}) => {
  if (!viewingEmp || !viewingRow) return null;

  const missingSlotsCount = viewingSlots.filter(s => !s.matchedLog && !s.recordedTime).length;
  const hasExplicitAbsence = viewingEmpLogs.some(
    l => l.checkType === 'ABSENT' || l.notes === 'غياب يدوي معتمد',
  );

  return (
    <div className="fixed inset-0 bg-black/60 z-50 flex items-center justify-center p-2.5 sm:p-4 backdrop-blur-xs">
      <div className="bg-white rounded-3xl shadow-2xl w-full max-w-2xl max-h-[90dvh] flex flex-col overflow-hidden animate-in zoom-in-95 border border-slate-200">
        <AttendanceDetailsHeader
          viewingEmp={viewingEmp}
          selectedDate={selectedDate}
          navCount={navCount}
          currentEmpNavIndex={currentEmpNavIndex}
          onPrevEmployee={onPrevEmployee}
          onNextEmployee={onNextEmployee}
          onClose={onClose}
        />

        {/* Scrollable Modal Body */}
        <div className="p-4 sm:p-5 overflow-y-auto space-y-4 flex-1">
          {/* Top KPI Summary Chips */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
            <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl">
              <div className="text-slate-500 font-medium text-[11px]">الوردية المقررة</div>
              <div className="font-bold text-slate-900 mt-0.5 truncate">{viewingRow.shift.name}</div>
              <div className="text-[10px] text-slate-500 font-mono tabular-nums">
                {viewingRow.shift.startTime} - {viewingRow.shift.endTime}
              </div>
            </div>
            <div className="p-2.5 bg-emerald-50/70 border border-emerald-200 rounded-xl">
              <div className="text-emerald-700 font-medium text-[11px]">ساعات العمل</div>
              <div className="font-black text-emerald-800 text-sm mt-0.5 font-mono tabular-nums">
                {viewingRow.workedHours} س{' '}
                <span className="text-emerald-600/70 text-[11px]">/ {viewingRow.scheduledHours} س</span>
              </div>
            </div>
            <div className="p-2.5 bg-amber-50/70 border border-amber-200 rounded-xl">
              <div className="text-amber-700 font-medium text-[11px]">التأخير والخروج</div>
              <div className="font-black text-amber-800 text-sm mt-0.5 font-mono tabular-nums">
                {viewingRow.lateMinutes > 0 || viewingRow.earlyMinutes > 0 ? (
                  <span className="text-xs">
                    {viewingRow.lateMinutes > 0 ? `تأخير: ${viewingRow.lateMinutes}د` : ''}
                    {viewingRow.lateMinutes > 0 && viewingRow.earlyMinutes > 0 ? ' • ' : ''}
                    {viewingRow.earlyMinutes > 0 ? `خروج: ${viewingRow.earlyMinutes}د` : ''}
                  </span>
                ) : (
                  'لا يوجد'
                )}
              </div>
            </div>
            <div className="p-2.5 bg-purple-50/70 border border-purple-200 rounded-xl">
              <div className="text-purple-700 font-medium text-[11px]">العمل الإضافي</div>
              <div className="font-black text-purple-800 text-sm mt-0.5 font-mono tabular-nums">
                {viewingRow.overtimeHours > 0 ? `+${viewingRow.overtimeHours} ساعة` : 'لا يوجد'}
              </div>
            </div>
            <div className="p-2.5 bg-blue-50/70 border border-blue-200 rounded-xl col-span-2 sm:col-span-1">
              <div className="text-blue-700 font-medium text-[11px]">حالة اليوم</div>
              <div className="font-bold text-sm mt-0.5">
                {viewingRow.status === 'present' && <span className="text-emerald-700">حاضر</span>}
                {viewingRow.status === 'late' && <span className="text-amber-700">متأخر</span>}
                {viewingRow.status === 'single_punch' && (
                  <span className="text-amber-800 tabular-nums">
                    بصمة ناقصة{' '}
                    {(viewingRow.missingPunchPenaltyMinutes || 0) > 0 &&
                      `(-${(viewingRow.missingPunchPenaltyMinutes || 0) / 60}س)`}
                  </span>
                )}
                {viewingRow.status === 'leave' && <span className="text-purple-700">في إجازة</span>}
                {viewingRow.status === 'weekend' && <span className="text-slate-600">عطلة</span>}
                {viewingRow.status === 'absent' && <span className="text-red-700">غائب</span>}
              </div>
            </div>
          </div>

          {(viewingRow.missingPunchPenaltyMinutes || 0) > 0 && (
            <div className="p-3 bg-amber-50 border border-amber-300 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-amber-900 text-xs">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-amber-100 border border-amber-200 flex items-center justify-center text-amber-700 shrink-0">
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <div>
                  <div className="font-bold text-sm tabular-nums">
                    يوجد نقص في بصمات هذا اليوم (خصم تأخير {(viewingRow.missingPunchPenaltyMinutes || 0) / 60} ساعة)
                  </div>
                  <div className="text-[11px] text-amber-800/80 mt-0.5">
                    وفق قاعدة المنظومة، تم احتساب خصم تأخير بمقدار {(viewingRow.missingPunchPenaltyMinutes || 0) / 60} ساعة على الراتب. اضغط على زر <strong>"تعبئة سريعة"</strong> أمام البصمة الناقصة أدناه لإلغاء الخصم فوراً.
                  </div>
                </div>
              </div>
              {missingSlotsCount > 0 && (
                <button
                  type="button"
                  onClick={onFillAllMissingSlots}
                  className="min-h-[36px] px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl transition-colors text-xs flex items-center gap-1 shadow-xs shrink-0 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>تعبئة وإلغاء الخصم</span>
                </button>
              )}
            </div>
          )}

          {hasExplicitAbsence && (
            <div className="p-3 bg-red-50 border border-red-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-red-800 text-xs">
              <div className="flex items-center gap-2.5">
                <div className="w-8 h-8 rounded-xl bg-red-100 flex items-center justify-center text-red-600 shrink-0">
                  <UserX className="w-4 h-4" />
                </div>
                <div>
                  <div className="font-bold text-sm text-red-900">الموظف مسجل كـ "غائب" لهذا اليوم (غياب يدوي معتمد)</div>
                  <div className="text-[11px] text-red-600 mt-0.5">تم احتساب ساعات العمل 0 وخصم اليوم من مسير الرواتب. يمكنك تسجيل الحضور أو إلغاء الغياب في أي وقت.</div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0 flex-wrap">
                <button
                  type="button"
                  onClick={() => onQuickToggleAttendance(viewingEmp, 'absent')}
                  className="min-h-[36px] px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl transition-colors text-xs flex items-center gap-1 shadow-xs cursor-pointer"
                >
                  <UserCheck className="w-3.5 h-3.5" />
                  <span>تسجيل حضور يدوي</span>
                </button>
                <button
                  type="button"
                  onClick={() => onResetManualDay(viewingEmp)}
                  className="min-h-[36px] px-2.5 py-1.5 bg-white hover:bg-red-100 text-red-700 border border-red-300 font-bold rounded-xl transition-colors text-xs flex items-center gap-1 cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                  <span>إلغاء الغياب</span>
                </button>
              </div>
            </div>
          )}

          {/* Required Punch Slots Section */}
          <div className="bg-slate-50/80 rounded-2xl border border-slate-200 p-3.5 sm:p-4 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-2.5 border-b border-slate-200">
              <div>
                <h4 className="font-bold text-slate-800 text-sm flex items-center gap-2">
                  <Clock className="w-4 h-4 text-blue-600" />
                  <span>حقول البصمات المطلوبة حسب جدول الموظف</span>
                </h4>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  تظهر هنا مواعيد الحضور والانصراف المقررة وفق الوردية، مع زر تعبئة سريع لأي بصمة غير مسجلة.
                </p>
              </div>

              <div className="flex items-center gap-1.5 self-start sm:self-auto flex-wrap">
                {canCreate && (
                  <button
                    type="button"
                    onClick={() => onQuickToggleAttendance(viewingEmp, viewingRow.status)}
                    className={`min-h-[36px] px-2.5 py-1.5 font-bold text-xs rounded-xl transition-all shadow-xs flex items-center gap-1.5 cursor-pointer ${
                      viewingRow.status === 'absent'
                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                        : 'bg-red-50 hover:bg-red-100 text-red-700 border border-red-200'
                    }`}
                    title={viewingRow.status === 'absent' ? 'تسجيل حضور الموظف اليوم' : 'تسجيل الموظف كغائب لليوم'}
                  >
                    {viewingRow.status === 'absent' ? (
                      <>
                        <UserCheck className="w-3.5 h-3.5" />
                        <span>تسجيل حضور يدوي</span>
                      </>
                    ) : (
                      <>
                        <UserX className="w-3.5 h-3.5" />
                        <span>تسجيل غياب يدوي</span>
                      </>
                    )}
                  </button>
                )}

                {missingSlotsCount > 0 && (
                  <button
                    type="button"
                    onClick={onFillAllMissingSlots}
                    className="min-h-[36px] px-2.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white font-bold text-xs rounded-xl transition-all shadow-xs flex items-center gap-1.5 cursor-pointer"
                    title="تعبئة كافة البصمات غير المسجلة لليوم"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>تعبئة كل الناقص ({missingSlotsCount})</span>
                  </button>
                )}
                {hasManualLogsForDate && (
                  <button
                    type="button"
                    onClick={() => onResetManualDay(viewingEmp)}
                    className="min-h-[36px] px-2.5 py-1.5 bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold text-xs rounded-xl transition-colors flex items-center gap-1 cursor-pointer"
                    title="إعادة ضبط إلى الوضع الافتراضي لليوم (إلغاء التعديل اليدوي)"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                    <span>إلغاء التعديل اليدوي</span>
                  </button>
                )}
              </div>
            </div>

            <div className="space-y-2.5">
              {viewingSlots.map(slot => (
                <AttendanceSlotCard
                  key={slot.id}
                  slot={slot}
                  inputTime={slotInputTimes[slot.id]}
                  onInputTimeChange={onSlotInputTimeChange}
                  onQuickFill={onQuickFillSlot}
                  onUndoPunch={onUndoSlotPunch}
                />
              ))}
            </div>
          </div>

          <AttendanceRawLogsSection
            logs={viewingEmpLogs}
            inlineAddOpen={inlineAddOpen}
            onToggleInlineAdd={onToggleInlineAdd}
            inlineAddTime={inlineAddTime}
            onInlineTimeChange={onInlineTimeChange}
            inlineAddType={inlineAddType}
            onInlineTypeChange={onInlineTypeChange}
            inlineAddNotes={inlineAddNotes}
            onInlineNotesChange={onInlineNotesChange}
            onCustomAddPunch={onCustomAddPunch}
            onUndoLog={onUndoSlotPunch}
          />
        </div>

        {/* Modal Footer */}
        <div className="p-4 bg-slate-50 border-t border-slate-200 flex justify-between items-center text-xs shrink-0">
          <div className="text-slate-500">
            إجمالي البصمات المقررة: <b className="font-mono tabular-nums text-slate-800">{viewingSlots.length}</b> • المسجلة:{' '}
            <b className="font-mono tabular-nums text-emerald-700">{viewingSlots.filter(s => Boolean(s.recordedTime)).length}</b>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] px-5 py-2 bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs rounded-xl transition-colors shadow-xs cursor-pointer"
          >
            إغلاق
          </button>
        </div>
      </div>
    </div>
  );
};
