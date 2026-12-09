import React from 'react';
import { AlertCircle, ArrowDownLeft, ArrowUpRight, Fingerprint, Plus, RotateCcw } from 'lucide-react';
import type { ViewingSlot } from '../types';
import { Badge } from '../../../../components/ui/Badge';
import { Button } from '../../../../components/ui/Button';
import { controlClasses } from '../../../../components/ui/uiClasses';

interface AttendanceSlotCardProps {
  slot: ViewingSlot;
  inputTime: string | undefined;
  onInputTimeChange: (slotId: string, time: string) => void;
  onQuickFill: (slot: ViewingSlot, time: string) => void;
  onUndoPunch: (logId: string) => void;
}

/** Renders an individual expected attendance punch slot with quick-fill or undo controls. */
export const AttendanceSlotCard: React.FC<AttendanceSlotCardProps> = ({
  slot,
  inputTime,
  onInputTimeChange,
  onQuickFill,
  onUndoPunch,
}) => {
  const isRecorded = Boolean(slot.recordedTime);
  const isManual = slot.isManual;
  const isAuto = slot.isAutoApproved;

  return (
    <div
      className={`flex flex-col justify-between gap-3 rounded-control border p-3 sm:flex-row sm:items-center ${
        isRecorded
          ? isManual
            ? 'border-warning-ink/30 bg-warning-soft/60'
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
              <span className="font-mono tabular-nums">المقرر: {slot.scheduledTime}</span>
            </Badge>
          </div>
          <div className="mt-0.5 text-[11px] text-ink-muted">{slot.periodName}</div>
        </div>
      </div>

      <div className="flex shrink-0 flex-wrap items-center gap-2 self-end sm:flex-nowrap sm:self-auto">
        {isRecorded ? (
          <>
            <span className="rounded-control border border-border-subtle bg-surface-card px-2.5 py-1 font-mono text-base font-black tabular-nums text-ink">
              {slot.recordedTime}
            </span>
            {isManual && (
              <Badge tone="warning" dot>
                مضافة يدوياً
              </Badge>
            )}
            {!isManual && !isAuto && (
              <Badge tone="info">
                <Fingerprint className="h-3.5 w-3.5" aria-hidden />
                بصمة جهاز ZK
              </Badge>
            )}
            {isAuto && <Badge tone="brand">معتمد تلقائياً</Badge>}
            {isManual && slot.matchedLog && (
              <Button
                variant="ghost"
                size="sm"
                icon={RotateCcw}
                className="text-danger-ink hover:bg-danger-soft hover:text-danger-ink"
                onClick={() => onUndoPunch(slot.matchedLog!.id)}
                title="التراجع عن هذه البصمة اليدوية وحذفها"
              >
                تراجع
              </Button>
            )}
          </>
        ) : (
          <>
            <Badge tone="danger">
              <AlertCircle className="h-3.5 w-3.5" aria-hidden />
              غير مسجلة
            </Badge>
            <input
              type="time"
              value={inputTime !== undefined ? inputTime : slot.scheduledTime}
              onChange={e => onInputTimeChange(slot.id, e.target.value)}
              className={controlClasses({ className: 'w-28 text-center font-mono font-bold tabular-nums' })}
              aria-label={`وقت ${slot.label}`}
              title="تعديل وقت البصمة قبل التعبئة إن رغبت"
            />
            <Button
              size="sm"
              icon={Plus}
              onClick={() => onQuickFill(slot, inputTime || slot.scheduledTime)}
              title="تعبئة هذه البصمة الآن بالوقت المحدد"
            >
              تعبئة سريعة
            </Button>
          </>
        )}
      </div>
    </div>
  );
};
