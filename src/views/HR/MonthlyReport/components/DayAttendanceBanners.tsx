import React from 'react';
import { AlertTriangle, RotateCcw, Sparkles, UserCheck, UserX } from 'lucide-react';
import type { HRDayAttendanceAnalysis, HRAttendanceLog } from '../../../../types';
import { Button } from '../../../../components/ui/Button';
import { DayStatusBadge } from './TimecardParts';

export interface DayAttendanceBannersProps {
  editingDayDate: string;
  editingDayAnalysis: HRDayAttendanceAnalysis;
  editingDayLogs: HRAttendanceLog[];
  onFillAllMissingForDay: (date: string) => void;
  onQuickToggleAttendance: (date: string, status: string) => void;
  onResetManualDay: (date: string) => void;
}

const Kpi: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="rounded-control bg-surface-muted p-2.5">
    <div className="text-[11px] text-ink-muted">{label}</div>
    <div className="mt-0.5 text-sm font-bold text-ink">{children}</div>
  </div>
);

export const DayAttendanceBanners: React.FC<DayAttendanceBannersProps> = ({
  editingDayDate,
  editingDayAnalysis,
  editingDayLogs,
  onFillAllMissingForDay,
  onQuickToggleAttendance,
  onResetManualDay,
}) => {
  const penaltyHours = (editingDayAnalysis.missingPunchPenaltyMinutes || 0) / 60;
  const isManualAbsent = editingDayLogs.some(
    l => l.checkType === 'ABSENT' || (l.notes && l.notes === 'غياب يدوي معتمد')
  );

  return (
    <>
      <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-4">
        <Kpi label="الوردية المقررة">
          <div className="truncate">{editingDayAnalysis.shift.name}</div>
          <div dir="ltr" className="text-end font-mono text-[10px] font-normal text-ink-muted">
            {editingDayAnalysis.shift.startTime} - {editingDayAnalysis.shift.endTime}
          </div>
        </Kpi>
        <Kpi label="ساعات العمل المحسوبة">
          <span className="tabular-nums text-success-ink">{editingDayAnalysis.workedHours} س</span>{' '}
          <span className="text-[11px] font-normal text-ink-muted">/ {editingDayAnalysis.scheduledHours || 8} س</span>
        </Kpi>
        <Kpi label="التأخير المسجل">
          <span className={editingDayAnalysis.lateMinutes > 0 ? 'text-warning-ink' : ''}>
            {editingDayAnalysis.lateMinutes > 0 ? `${editingDayAnalysis.lateMinutes} دقيقة` : 'لا يوجد'}
          </span>
        </Kpi>
        <Kpi label="حالة اليوم">
          <DayStatusBadge day={editingDayAnalysis} />
        </Kpi>
      </div>

      {penaltyHours > 0 && (
        <div
          role="alert"
          className="flex flex-col justify-between gap-3 rounded-control bg-warning-soft p-3 text-xs text-warning-ink sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-2.5">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            <div>
              <div className="text-sm font-bold">
                يوجد نقص في بصمات هذا اليوم (خصم تأخير {penaltyHours} ساعة)
              </div>
              <div className="mt-0.5 text-[11px]">
                وفق قاعدة المنظومة، تم احتساب خصم تأخير بمقدار {penaltyHours} ساعة على الراتب. اضغط على زر{' '}
                <strong>&quot;تعبئة سريعة&quot;</strong> أمام البصمة الناقصة أدناه لإلغاء الخصم فوراً.
              </div>
            </div>
          </div>
          <Button size="sm" icon={Sparkles} onClick={() => onFillAllMissingForDay(editingDayDate)} className="shrink-0">
            تعبئة وإلغاء الخصم
          </Button>
        </div>
      )}

      {isManualAbsent && (
        <div
          role="alert"
          className="flex flex-col justify-between gap-3 rounded-control bg-danger-soft p-3 text-xs text-danger-ink sm:flex-row sm:items-center"
        >
          <div className="flex items-start gap-2.5">
            <UserX className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            <div>
              <div className="text-sm font-bold">الموظف مسجل كـ &quot;غائب&quot; لهذا اليوم (غياب يدوي معتمد)</div>
              <div className="mt-0.5 text-[11px]">
                تم احتساب ساعات العمل 0 وخصم اليوم من مسير الرواتب. يمكنك تسجيل الحضور أو إلغاء الغياب في أي وقت.
              </div>
            </div>
          </div>
          <div className="flex shrink-0 flex-wrap items-center gap-2">
            <Button size="sm" icon={UserCheck} onClick={() => onQuickToggleAttendance(editingDayDate, 'absent')}>
              تسجيل حضور يدوي
            </Button>
            <Button variant="secondary" size="sm" icon={RotateCcw} onClick={() => onResetManualDay(editingDayDate)}>
              إلغاء الغياب
            </Button>
          </div>
        </div>
      )}
    </>
  );
};
