import React from 'react';
import { AlertTriangle, Sparkles, UserX, UserCheck, RotateCcw } from 'lucide-react';
import type { HRDayAttendanceAnalysis, HRAttendanceLog } from '../../../../types';

export interface DayAttendanceBannersProps {
  editingDayDate: string;
  editingDayAnalysis: HRDayAttendanceAnalysis;
  editingDayLogs: HRAttendanceLog[];
  onFillAllMissingForDay: (date: string) => void;
  onQuickToggleAttendance: (date: string, status: string) => void;
  onResetManualDay: (date: string) => void;
}

export const DayAttendanceBanners: React.FC<DayAttendanceBannersProps> = ({
  editingDayDate,
  editingDayAnalysis,
  editingDayLogs,
  onFillAllMissingForDay,
  onQuickToggleAttendance,
  onResetManualDay,
}) => {
  return (
    <>
      {/* Top KPI Summary Chips */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
        <div className="p-2.5 bg-slate-50 border border-slate-200 rounded-xl">
          <div className="text-slate-500 font-medium text-[11px]">الوردية المقررة</div>
          <div className="font-bold text-slate-900 mt-0.5 truncate">{editingDayAnalysis.shift.name}</div>
          <div className="text-[10px] text-slate-500 font-mono">
            {editingDayAnalysis.shift.startTime} - {editingDayAnalysis.shift.endTime}
          </div>
        </div>
        <div className="p-2.5 bg-emerald-50/70 border border-emerald-200 rounded-xl">
          <div className="text-emerald-700 font-medium text-[11px]">ساعات العمل المحسوبة</div>
          <div className="font-black text-emerald-800 text-sm mt-0.5 font-mono">
            {editingDayAnalysis.workedHours} س{' '}
            <span className="text-emerald-600/70 text-[11px]">
              / {editingDayAnalysis.scheduledHours || 8} س
            </span>
          </div>
        </div>
        <div className="p-2.5 bg-amber-50/70 border border-amber-200 rounded-xl">
          <div className="text-amber-700 font-medium text-[11px]">التأخير المسجل</div>
          <div className="font-black text-amber-800 text-sm mt-0.5 font-mono">
            {editingDayAnalysis.lateMinutes > 0 ? `${editingDayAnalysis.lateMinutes} دقيقة` : 'لا يوجد'}
          </div>
        </div>
        <div className="p-2.5 bg-blue-50/70 border border-blue-200 rounded-xl">
          <div className="text-blue-700 font-medium text-[11px]">حالة اليوم</div>
          <div className="font-bold text-sm mt-0.5">
            {editingDayAnalysis.status === 'present' && <span className="text-emerald-700">حاضر</span>}
            {editingDayAnalysis.status === 'late' && <span className="text-amber-700">متأخر</span>}
            {editingDayAnalysis.status === 'single_punch' && (
              <span className="text-amber-800 font-bold">
                بصمة ناقصة{' '}
                {(editingDayAnalysis.missingPunchPenaltyMinutes || 0) > 0 &&
                  `(-${(editingDayAnalysis.missingPunchPenaltyMinutes || 0) / 60}س)`}
              </span>
            )}
            {editingDayAnalysis.status === 'leave' && <span className="text-purple-700">في إجازة</span>}
            {editingDayAnalysis.status === 'weekend' && <span className="text-slate-600">عطلة</span>}
            {editingDayAnalysis.status === 'absent' && <span className="text-red-700">غائب</span>}
          </div>
        </div>
      </div>

      {/* Missing Punch Penalty Warning Banner */}
      {(editingDayAnalysis.missingPunchPenaltyMinutes || 0) > 0 && (
        <div className="p-3 bg-amber-50 border border-amber-300 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-amber-900 text-xs">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-100 border border-amber-200 flex items-center justify-center text-amber-700 shrink-0">
              <AlertTriangle className="w-4 h-4" />
            </div>
            <div>
              <div className="font-bold text-sm">
                يوجد نقص في بصمات هذا اليوم (خصم تأخير{' '}
                {(editingDayAnalysis.missingPunchPenaltyMinutes || 0) / 60} ساعة)
              </div>
              <div className="text-[11px] text-amber-800/80 mt-0.5">
                وفق قاعدة المنظومة، تم احتساب خصم تأخير بمقدار{' '}
                {(editingDayAnalysis.missingPunchPenaltyMinutes || 0) / 60} ساعة على الراتب. اضغط على
                زر <strong>&quot;تعبئة سريعة&quot;</strong> أمام البصمة الناقصة أدناه لإلغاء الخصم فوراً.
              </div>
            </div>
          </div>
          <button
            onClick={() => onFillAllMissingForDay(editingDayDate)}
            className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl transition-colors text-xs flex items-center gap-1 shadow-xs shrink-0"
          >
            <Sparkles className="w-3.5 h-3.5" />
            <span>تعبئة وإلغاء الخصم</span>
          </button>
        </div>
      )}

      {/* Explicit Absence Warning Banner */}
      {editingDayLogs.some(
        (l) => l.checkType === 'ABSENT' || (l.notes && l.notes === 'غياب يدوي معتمد')
      ) && (
        <div className="p-3 bg-red-50 border border-red-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-red-800 text-xs">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-red-100 flex items-center justify-center text-red-600 shrink-0">
              <UserX className="w-4 h-4" />
            </div>
            <div>
              <div className="font-bold text-sm text-red-900">
                الموظف مسجل كـ &quot;غائب&quot; لهذا اليوم (غياب يدوي معتمد)
              </div>
              <div className="text-[11px] text-red-600 mt-0.5">
                تم احتساب ساعات العمل 0 وخصم اليوم من مسير الرواتب. يمكنك تسجيل الحضور أو إلغاء
                الغياب في أي وقت.
              </div>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              onClick={() => onQuickToggleAttendance(editingDayDate, 'absent')}
              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-700 text-white font-bold rounded-xl transition-colors text-xs flex items-center gap-1 shadow-xs"
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>تسجيل حضور يدوي</span>
            </button>
            <button
              onClick={() => onResetManualDay(editingDayDate)}
              className="px-2.5 py-1.5 bg-white hover:bg-red-100 text-red-700 border border-red-300 font-bold rounded-xl transition-colors text-xs flex items-center gap-1"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>إلغاء الغياب</span>
            </button>
          </div>
        </div>
      )}
    </>
  );
};
