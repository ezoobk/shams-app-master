import React from 'react';
import {
  AlertCircle,
  ArrowDownLeft,
  ArrowUpRight,
  Check,
  Clock,
  Fingerprint,
  Pencil,
  Plus,
  RotateCcw,
  Sparkles,
  Trash2,
  UserCheck,
  UserX,
  X,
} from 'lucide-react';
import type { HRAttendanceLog, HRDayAttendanceAnalysis } from '../../../../types';
import type { ViewingSlot } from '../types';
import { Badge } from '../../../../components/ui/Badge';
import { Button, IconButton } from '../../../../components/ui/Button';
import { controlClasses } from '../../../../components/ui/uiClasses';

export interface DayAttendanceSlotsTableProps {
  editingSlots: ViewingSlot[];
  editingDayDate: string;
  editingDayAnalysis: HRDayAttendanceAnalysis;
  editingDayLogs: HRAttendanceLog[];
  editingSlotId: string | null;
  setEditingSlotId: (id: string | null) => void;
  editTimeValue: string;
  setEditTimeValue: (val: string) => void;
  slotInputTimes: { [slotId: string]: string };
  setSlotInputTimes: React.Dispatch<React.SetStateAction<{ [slotId: string]: string }>>;
  hasCreatePermission: boolean;
  onQuickToggleAttendance: (date: string, status: string) => void;
  onFillMissingSlotsInModal: () => void;
  onResetManualDay: (date: string) => void;
  onEditExistingPunch: (logId: string, newTime: string, dateStr: string) => void;
  onQuickFillSlot: (slot: ViewingSlot, timeStr: string, targetDate: string) => void;
  onDeleteOrUndoPunch: (logId: string) => void;
}

const TIME_INPUT = controlClasses({ className: 'w-28 text-center font-mono font-bold' });

export const DayAttendanceSlotsTable: React.FC<DayAttendanceSlotsTableProps> = ({
  editingSlots,
  editingDayDate,
  editingDayAnalysis,
  editingDayLogs,
  editingSlotId,
  setEditingSlotId,
  editTimeValue,
  setEditTimeValue,
  slotInputTimes,
  setSlotInputTimes,
  hasCreatePermission,
  onQuickToggleAttendance,
  onFillMissingSlotsInModal,
  onResetManualDay,
  onEditExistingPunch,
  onQuickFillSlot,
  onDeleteOrUndoPunch,
}) => {
  const missingCount = editingSlots.filter(s => !s.matchedLog && !s.recordedTime).length;
  const isAbsent = editingDayAnalysis.status === 'absent';
  const hasManual = editingDayLogs.some(
    l => l.source === 'manual' || l.checkType === 'ABSENT' || (l.notes && l.notes.includes('يدو'))
  );

  return (
    <section className="space-y-3">
      <div className="flex flex-col justify-between gap-2 border-b border-border-subtle pb-2.5 sm:flex-row sm:items-center">
        <div>
          <h4 className="flex items-center gap-2 text-sm font-bold text-ink">
            <Clock className="h-4 w-4 text-brand-primary" aria-hidden />
            حقول البصمات المطلوبة لليوم حسب جدول الموظف
          </h4>
          <p className="mt-0.5 text-[11px] text-ink-muted">
            يمكنك تعبئة أي حركة دخول أو خروج ناقصة، أو تعديل وتصحيح التوقيت المسجل بنقرة واحدة.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {hasCreatePermission && (
            <Button
              variant={isAbsent ? 'primary' : 'ghost'}
              size="sm"
              icon={isAbsent ? UserCheck : UserX}
              onClick={() => onQuickToggleAttendance(editingDayDate, editingDayAnalysis.status)}
              title={isAbsent ? 'تسجيل حضور الموظف اليوم' : 'تسجيل الموظف كغائب لليوم'}
              className={isAbsent ? '' : 'text-danger-ink hover:bg-danger-soft hover:text-danger-ink'}
            >
              {isAbsent ? 'تسجيل حضور يدوي' : 'تسجيل غياب يدوي'}
            </Button>
          )}
          {missingCount > 0 && (
            <Button
              size="sm"
              icon={Sparkles}
              onClick={onFillMissingSlotsInModal}
              title="تعبئة كافة البصمات غير المسجلة لهذا اليوم"
            >
              تعبئة كل الناقص ({missingCount})
            </Button>
          )}
          {hasManual && (
            <Button
              variant="secondary"
              size="sm"
              icon={RotateCcw}
              onClick={() => onResetManualDay(editingDayDate)}
              title="إعادة ضبط إلى الوضع الافتراضي لليوم (إلغاء التعديل اليدوي)"
            >
              إلغاء التعديل اليدوي
            </Button>
          )}
        </div>
      </div>

      <ul className="space-y-2">
        {editingSlots.map(slot => {
          const isRecorded = Boolean(slot.recordedTime);
          const isManual = slot.isManual;
          const isAuto = slot.isAutoApproved;
          const isInlineEditing = editingSlotId === slot.id;

          return (
            <li
              key={slot.id}
              className={`flex flex-col justify-between gap-3 rounded-control border p-3 sm:flex-row sm:items-center ${
                isRecorded
                  ? isManual
                    ? 'border-warning-ink/30 bg-warning-soft/60'
                    : isAuto
                      ? 'border-border-subtle bg-info-soft/50'
                      : 'border-border-subtle bg-surface-card'
                  : 'border-dashed border-danger-ink/30 bg-surface-card'
              }`}
            >
              <div className="flex min-w-0 items-center gap-3">
                <span
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-control ${
                    slot.type === 'I' ? 'bg-success-soft text-success-ink' : 'bg-info-soft text-info-ink'
                  }`}
                >
                  {slot.type === 'I' ? (
                    <ArrowDownLeft className="h-4 w-4" aria-hidden />
                  ) : (
                    <ArrowUpRight className="h-4 w-4" aria-hidden />
                  )}
                </span>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-ink sm:text-sm">
                    <span>{slot.label}</span>
                    <Badge tone="neutral">
                      <span className="tabular-nums">
                        المقرر: <span className="font-mono">{slot.scheduledTime}</span>
                      </span>
                    </Badge>
                  </div>
                  <div className="mt-0.5 text-[11px] text-ink-muted">{slot.periodName}</div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 sm:flex-nowrap">
                {isRecorded ? (
                  isInlineEditing ? (
                    <>
                      <input
                        type="time"
                        aria-label={`وقت ${slot.label} الجديد`}
                        value={editTimeValue}
                        onChange={e => setEditTimeValue(e.target.value)}
                        className={TIME_INPUT}
                        autoFocus
                      />
                      <IconButton
                        icon={Check}
                        size="sm"
                        variant="primary"
                        label="حفظ الوقت الجديد"
                        onClick={async () => {
                          if (slot.matchedLog) {
                            onEditExistingPunch(slot.matchedLog.id, editTimeValue, editingDayDate);
                          } else {
                            onQuickFillSlot(slot, editTimeValue, editingDayDate);
                          }
                          setEditingSlotId(null);
                        }}
                      />
                      <IconButton icon={X} size="sm" label="إلغاء التعديل" onClick={() => setEditingSlotId(null)} />
                    </>
                  ) : (
                    <>
                      <span className="rounded-control border border-border-subtle bg-surface-card px-2.5 py-1 font-mono text-base font-black text-ink">
                        {slot.recordedTime}
                      </span>
                      {isManual && <Badge tone="warning" dot>مضافة يدوياً</Badge>}
                      {!isManual && !isAuto && (
                        <Badge tone="info">
                          <Fingerprint className="h-3.5 w-3.5" aria-hidden />
                          بصمة جهاز ZK
                        </Badge>
                      )}
                      {isAuto && <Badge tone="brand">معتمد تلقائياً</Badge>}
                      {hasCreatePermission && (
                        <IconButton
                          icon={Pencil}
                          size="sm"
                          label={`تعديل وقت ${slot.label}`}
                          onClick={() => {
                            setEditingSlotId(slot.id);
                            setEditTimeValue(slot.recordedTime || slot.scheduledTime);
                          }}
                        />
                      )}
                      {hasCreatePermission && slot.matchedLog && (
                        <IconButton
                          icon={Trash2}
                          size="sm"
                          label={`حذف بصمة ${slot.label}`}
                          className="text-danger-ink hover:bg-danger-soft hover:text-danger-ink"
                          onClick={() => onDeleteOrUndoPunch(slot.matchedLog!.id)}
                        />
                      )}
                    </>
                  )
                ) : (
                  <>
                    <Badge tone="danger">
                      <AlertCircle className="h-3.5 w-3.5" aria-hidden />
                      غير مسجلة
                    </Badge>
                    <input
                      type="time"
                      aria-label={`وقت ${slot.label}`}
                      value={slotInputTimes[slot.id] !== undefined ? slotInputTimes[slot.id] : slot.scheduledTime}
                      onChange={e => setSlotInputTimes(prev => ({ ...prev, [slot.id]: e.target.value }))}
                      className={TIME_INPUT}
                      title="تعديل وقت البصمة قبل التعبئة إن رغبت"
                    />
                    <Button
                      size="sm"
                      icon={Plus}
                      onClick={() => onQuickFillSlot(slot, slotInputTimes[slot.id] || slot.scheduledTime, editingDayDate)}
                      title="تعبئة هذه البصمة الآن بالوقت المحدد"
                    >
                      تعبئة سريعة
                    </Button>
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
};
