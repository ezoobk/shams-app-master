import React from 'react';
import { Pencil, Plus, RotateCcw, Sparkles, UserCheck, UserX } from 'lucide-react';
import type { HRShift } from '../../../../types';
import type { SlotKey } from '../types';
import type { TimecardDay } from '../utils/timecardHelpers';
import { Badge, type BadgeTone } from '../../../../components/ui/Badge';
import { Button, IconButton } from '../../../../components/ui/Button';

const SLOT_TONE: Record<SlotKey, string> = {
  p1_in: 'bg-success-soft text-success-ink',
  p1_out: 'bg-surface-muted text-ink',
  p2_in: 'bg-brand-soft text-brand-ink',
  p2_out: 'bg-info-soft text-info-ink',
};

const CHIP =
  'inline-flex min-h-7 items-center gap-1 rounded-control px-2 font-mono text-xs font-bold tabular-nums transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-soft-strong';

export interface PunchSlotProps {
  day: TimecardDay;
  slotKey: SlotKey;
  label: string;
  time: string | null | undefined;
  punchingCell: string | null;
  onOpenDayModal: (date: string) => void;
  onDirectCellPunch: (dateStr: string, slotKey: SlotKey, dayShift?: HRShift, dayShifts?: HRShift[]) => void;
  getSlotScheduledTime: (slotKey: SlotKey, dayShift?: HRShift, dayShifts?: HRShift[]) => string;
}

/** A recorded punch (opens the day editor) or an empty slot (punches at the scheduled time). */
export const PunchSlot: React.FC<PunchSlotProps> = ({
  day,
  slotKey,
  label,
  time,
  punchingCell,
  onOpenDayModal,
  onDirectCellPunch,
  getSlotScheduledTime,
}) =>
  time ? (
    <button
      type="button"
      onClick={() => onOpenDayModal(day.date)}
      className={`group ${CHIP} ${SLOT_TONE[slotKey]} hover:brightness-95`}
      aria-label={`${label} ${time} - تعديل`}
      title={`تعديل ${label} (فتح نافذة التفاصيل)`}
    >
      {time}
      <Pencil className="h-2.5 w-2.5 opacity-50 group-hover:opacity-100" aria-hidden />
    </button>
  ) : (
    <button
      type="button"
      onClick={() => onDirectCellPunch(day.date, slotKey, day.shift, day.shifts)}
      disabled={punchingCell === `${day.date}_${slotKey}`}
      className={`group ${CHIP} border border-dashed border-border-strong font-normal text-ink-muted hover:border-brand-primary hover:bg-brand-soft hover:text-brand-ink disabled:opacity-50`}
      aria-label={`تسجيل ${label}`}
      title={`تسجيل ${label} مباشرة (${getSlotScheduledTime(slotKey, day.shift, day.shifts)})`}
    >
      --:--
      <Plus className="h-2.5 w-2.5 opacity-50 group-hover:opacity-100" aria-hidden />
    </button>
  );

const STATUS: Record<string, { label: string; tone: BadgeTone }> = {
  present: { label: 'حاضر', tone: 'success' },
  late: { label: 'متأخر', tone: 'warning' },
  single_punch: { label: 'بصمة ناقصة', tone: 'warning' },
  leave: { label: 'إجازة', tone: 'info' },
  weekend: { label: 'عطلة', tone: 'neutral' },
  absent: { label: 'غائب', tone: 'danger' },
};

export const DayStatusBadge: React.FC<{ day: TimecardDay }> = ({ day }) => {
  const meta = STATUS[day.status];
  if (!meta) return null;
  const penalty = day.missingPunchPenaltyMinutes || 0;
  return (
    <Badge tone={meta.tone}>
      {meta.label}
      {day.status === 'single_punch' && penalty > 0 && ` (-${penalty / 60}س)`}
    </Badge>
  );
};

/** Missing-punch penalty or late minutes, plus early-leave minutes; a dash when none. */
export const DayLateEarly: React.FC<{ day: TimecardDay }> = ({ day }) => {
  const penalty = day.missingPunchPenaltyMinutes || 0;
  if (!((day.lateMinutes || 0) > 0 || (day.earlyMinutes || 0) > 0)) {
    return <span className="text-ink-muted/60">-</span>;
  }
  return (
    <span className="flex flex-col items-center gap-0.5">
      {penalty > 0 ? (
        <Badge tone="danger" title={`خصم عدم وجود البصمة (${penalty / 60} ساعة)`}>
          خصم بصمة: {penalty / 60}س{day.lateMinutes - penalty > 0 && ` (+${day.lateMinutes - penalty}د)`}
        </Badge>
      ) : (
        (day.lateMinutes || 0) > 0 && (
          <Badge tone="warning" title="تأخير صباحي">
            تأخير: {day.lateMinutes} د
          </Badge>
        )
      )}
      {(day.earlyMinutes || 0) > 0 && (
        <Badge tone="warning" title="خروج مبكر">
          خروج: {day.earlyMinutes} د
        </Badge>
      )}
    </span>
  );
};

export const DayOvertime: React.FC<{ hours: number }> = ({ hours }) =>
  hours > 0 ? <Badge tone="info">+{hours} س</Badge> : <span className="text-ink-muted/60">-</span>;

export interface DayActionsProps {
  day: TimecardDay;
  compact: boolean;
  canFill: boolean;
  hasCreatePermission: boolean;
  isManualModified: boolean;
  onOpenDayModal: (date: string) => void;
  onFillAllMissingForDay: (date: string) => void;
  onQuickToggleAttendanceForDay: (date: string, currentStatus: string) => void;
  onResetManualDay: (date: string) => void;
}

/** Edit / quick-fill / present-absent toggle / reset for one day: icon buttons in the table, labelled in cards. */
export const DayActions: React.FC<DayActionsProps> = ({
  day,
  compact,
  canFill,
  hasCreatePermission,
  isManualModified,
  onOpenDayModal,
  onFillAllMissingForDay,
  onQuickToggleAttendanceForDay,
  onResetManualDay,
}) => {
  const isAbsent = day.status === 'absent';
  const actions = [
    { show: true, icon: Pencil, short: 'تعديل', label: 'تعديل وتعبئة بصمات هذا اليوم', onClick: () => onOpenDayModal(day.date), className: '' },
    {
      show: canFill,
      icon: Sparkles,
      short: 'تعبئة',
      label: 'تعبئة سريعة لكافة البصمات الناقصة لهذا اليوم وفق الوردية',
      onClick: () => onFillAllMissingForDay(day.date),
      className: 'text-success-ink hover:bg-success-soft hover:text-success-ink',
    },
    {
      show: hasCreatePermission,
      icon: isAbsent ? UserCheck : UserX,
      short: isAbsent ? 'حضور' : 'غياب',
      label: isAbsent ? 'تسجيل حضور اليوم (يدوي)' : 'تسجيل غياب اليوم (يدوي)',
      onClick: () => onQuickToggleAttendanceForDay(day.date, isAbsent ? 'absent' : 'present'),
      className: isAbsent
        ? 'text-success-ink hover:bg-success-soft hover:text-success-ink'
        : 'text-danger-ink hover:bg-danger-soft hover:text-danger-ink',
    },
    {
      show: isManualModified,
      icon: RotateCcw,
      short: 'ضبط',
      label: 'إعادة ضبط إلى الوضع الافتراضي لليوم (إلغاء التعديل اليدوي)',
      onClick: () => onResetManualDay(day.date),
      className: '',
    },
  ].filter(a => a.show);

  return (
    <div className={`flex items-center gap-1 ${compact ? 'flex-nowrap justify-center gap-0' : 'flex-wrap justify-end'}`}>
      {actions.map(a =>
        compact ? (
          <IconButton key={a.short} icon={a.icon} size="sm" label={a.label} onClick={a.onClick} className={a.className} />
        ) : (
          <Button
            key={a.short}
            variant="ghost"
            size="sm"
            icon={a.icon}
            title={a.label}
            onClick={a.onClick}
            className={a.className}
          >
            {a.short}
          </Button>
        )
      )}
    </div>
  );
};
