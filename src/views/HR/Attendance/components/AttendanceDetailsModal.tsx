import React from 'react';
import {
  AlertTriangle, Clock, RotateCcw, Sparkles, UserCheck, UserX,
} from 'lucide-react';
import type { HRAttendanceLog, HRDayAttendanceAnalysis, HREmployee } from '../../../../types';
import type { ViewingSlot } from '../types';
import { Modal } from '../../../../components/ui/Modal';
import { Badge, type BadgeTone } from '../../../../components/ui/Badge';
import { Button } from '../../../../components/ui/Button';
import { AttendanceDetailsMeta, AttendanceDetailsTitle } from './AttendanceDetailsHeader';
import { AttendanceSlotCard } from './AttendanceSlotCard';
import { AttendanceRawLogsSection } from './AttendanceRawLogsSection';

const STATUS_LABEL: Record<string, { label: string; tone: BadgeTone }> = {
  present: { label: 'حاضر', tone: 'success' },
  late: { label: 'متأخر', tone: 'warning' },
  single_punch: { label: 'بصمة ناقصة', tone: 'warning' },
  leave: { label: 'في إجازة', tone: 'info' },
  weekend: { label: 'عطلة', tone: 'neutral' },
  absent: { label: 'غائب', tone: 'danger' },
};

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

  const recordedCount = viewingSlots.filter(s => Boolean(s.recordedTime)).length;
  const penaltyHours = (viewingRow.missingPunchPenaltyMinutes || 0) / 60;
  const status = STATUS_LABEL[viewingRow.status];

  return (
    <Modal
      isOpen
      onClose={onClose}
      size="lg"
      title={
        <AttendanceDetailsTitle
          viewingEmp={viewingEmp}
          navCount={navCount}
          currentEmpNavIndex={currentEmpNavIndex}
          onPrevEmployee={onPrevEmployee}
          onNextEmployee={onNextEmployee}
        />
      }
      description={<AttendanceDetailsMeta viewingEmp={viewingEmp} selectedDate={selectedDate} />}
      footer={
        <>
          <p className="me-auto text-xs text-ink-muted">
            إجمالي البصمات المقررة: <b className="font-mono tabular-nums text-ink">{viewingSlots.length}</b> • المسجلة:{' '}
            <b className="font-mono tabular-nums text-success-ink">{recordedCount}</b>
          </p>
          <Button variant="secondary" onClick={onClose}>
            إغلاق
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-5">
          <div className="rounded-control bg-surface-muted p-2.5">
            <div className="text-[11px] font-medium text-ink-muted">الوردية المقررة</div>
            <div className="mt-0.5 truncate font-bold text-ink">{viewingRow.shift.name}</div>
            <div className="font-mono text-[10px] tabular-nums text-ink-muted">
              {viewingRow.shift.startTime} - {viewingRow.shift.endTime}
            </div>
          </div>
          <div className="rounded-control bg-success-soft p-2.5 text-success-ink">
            <div className="text-[11px] font-medium">ساعات العمل</div>
            <div className="mt-0.5 font-mono text-sm font-black tabular-nums">
              {viewingRow.workedHours} س <span className="text-[11px] opacity-70">/ {viewingRow.scheduledHours} س</span>
            </div>
          </div>
          <div className="rounded-control bg-warning-soft p-2.5 text-warning-ink">
            <div className="text-[11px] font-medium">التأخير والخروج</div>
            <div className="mt-0.5 font-mono text-sm font-black tabular-nums">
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
          <div className="rounded-control bg-brand-soft p-2.5 text-brand-ink">
            <div className="text-[11px] font-medium">العمل الإضافي</div>
            <div className="mt-0.5 font-mono text-sm font-black tabular-nums">
              {viewingRow.overtimeHours > 0 ? `+${viewingRow.overtimeHours} ساعة` : 'لا يوجد'}
            </div>
          </div>
          <div className="col-span-2 rounded-control bg-surface-muted p-2.5 sm:col-span-1">
            <div className="text-[11px] font-medium text-ink-muted">حالة اليوم</div>
            <div className="mt-1">
              {status && (
                <Badge tone={status.tone} dot>
                  <span className="tabular-nums">
                    {status.label}
                    {viewingRow.status === 'single_punch' && penaltyHours > 0 && ` (-${penaltyHours}س)`}
                  </span>
                </Badge>
              )}
            </div>
          </div>
        </div>

        {penaltyHours > 0 && (
          <div className="flex flex-col justify-between gap-3 rounded-card bg-warning-soft p-3 text-xs text-warning-ink sm:flex-row sm:items-center">
            <div className="flex items-start gap-2.5">
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              <div>
                <div className="text-sm font-bold tabular-nums">
                  يوجد نقص في بصمات هذا اليوم (خصم تأخير {penaltyHours} ساعة)
                </div>
                <div className="mt-0.5 text-[11px] opacity-80">
                  وفق قاعدة المنظومة، تم احتساب خصم تأخير بمقدار {penaltyHours} ساعة على الراتب. اضغط على زر{' '}
                  <strong>"تعبئة سريعة"</strong> أمام البصمة الناقصة أدناه لإلغاء الخصم فوراً.
                </div>
              </div>
            </div>
            {missingSlotsCount > 0 && (
              <Button size="sm" icon={Sparkles} className="shrink-0" onClick={onFillAllMissingSlots}>
                تعبئة وإلغاء الخصم
              </Button>
            )}
          </div>
        )}

        {hasExplicitAbsence && (
          <div className="flex flex-col justify-between gap-3 rounded-card bg-danger-soft p-3 text-xs text-danger-ink sm:flex-row sm:items-center">
            <div className="flex items-start gap-2.5">
              <UserX className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
              <div>
                <div className="text-sm font-bold">الموظف مسجل كـ "غائب" لهذا اليوم (غياب يدوي معتمد)</div>
                <div className="mt-0.5 text-[11px] opacity-80">
                  تم احتساب ساعات العمل 0 وخصم اليوم من مسير الرواتب. يمكنك تسجيل الحضور أو إلغاء الغياب في أي وقت.
                </div>
              </div>
            </div>
            <div className="flex shrink-0 flex-wrap items-center gap-2">
              <Button size="sm" icon={UserCheck} onClick={() => onQuickToggleAttendance(viewingEmp, 'absent')}>
                تسجيل حضور يدوي
              </Button>
              <Button variant="secondary" size="sm" icon={RotateCcw} onClick={() => onResetManualDay(viewingEmp)}>
                إلغاء الغياب
              </Button>
            </div>
          </div>
        )}

        <section className="space-y-3 rounded-card border border-border-subtle bg-surface-app p-3.5 sm:p-4">
          <div className="flex flex-col justify-between gap-2 border-b border-border-subtle pb-2.5 sm:flex-row sm:items-center">
            <div>
              <h4 className="flex items-center gap-2 text-sm font-bold text-ink">
                <Clock className="h-4 w-4 text-brand-primary" aria-hidden />
                <span>حقول البصمات المطلوبة حسب جدول الموظف</span>
              </h4>
              <p className="mt-0.5 text-[11px] text-ink-muted">
                تظهر هنا مواعيد الحضور والانصراف المقررة وفق الوردية، مع زر تعبئة سريع لأي بصمة غير مسجلة.
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-1.5 self-start sm:self-auto">
              {canCreate && (
                <Button
                  size="sm"
                  variant={viewingRow.status === 'absent' ? 'primary' : 'secondary'}
                  icon={viewingRow.status === 'absent' ? UserCheck : UserX}
                  className={viewingRow.status === 'absent' ? '' : 'text-danger-ink hover:bg-danger-soft hover:text-danger-ink'}
                  onClick={() => onQuickToggleAttendance(viewingEmp, viewingRow.status)}
                  title={viewingRow.status === 'absent' ? 'تسجيل حضور الموظف اليوم' : 'تسجيل الموظف كغائب لليوم'}
                >
                  {viewingRow.status === 'absent' ? 'تسجيل حضور يدوي' : 'تسجيل غياب يدوي'}
                </Button>
              )}
              {missingSlotsCount > 0 && (
                <Button
                  size="sm"
                  variant="soft"
                  icon={Sparkles}
                  onClick={onFillAllMissingSlots}
                  title="تعبئة كافة البصمات غير المسجلة لليوم"
                >
                  تعبئة كل الناقص ({missingSlotsCount})
                </Button>
              )}
              {hasManualLogsForDate && (
                <Button
                  size="sm"
                  variant="ghost"
                  icon={RotateCcw}
                  onClick={() => onResetManualDay(viewingEmp)}
                  title="إعادة ضبط إلى الوضع الافتراضي لليوم (إلغاء التعديل اليدوي)"
                >
                  إلغاء التعديل اليدوي
                </Button>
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
        </section>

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
    </Modal>
  );
};
