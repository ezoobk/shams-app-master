import React from 'react';
import { Fingerprint, Plus, Trash2 } from 'lucide-react';
import type { HRAttendanceLog } from '../../../../types';
import { Badge } from '../../../../components/ui/Badge';
import { Button, IconButton } from '../../../../components/ui/Button';
import { Field, Input, MultilineInput, Select } from '../../../../components/ui/Field';

interface AttendanceRawLogsSectionProps {
  logs: HRAttendanceLog[];
  inlineAddOpen: boolean;
  onToggleInlineAdd: () => void;
  inlineAddTime: string;
  onInlineTimeChange: (val: string) => void;
  inlineAddType: string;
  onInlineTypeChange: (val: string) => void;
  inlineAddNotes: string;
  onInlineNotesChange: (val: string) => void;
  onCustomAddPunch: () => void;
  onUndoLog: (logId: string) => void;
}

/** Raw daily attendance logs section inside the detail modal, including inline custom punch entry. */
export const AttendanceRawLogsSection: React.FC<AttendanceRawLogsSectionProps> = ({
  logs,
  inlineAddOpen,
  onToggleInlineAdd,
  inlineAddTime,
  onInlineTimeChange,
  inlineAddType,
  onInlineTypeChange,
  inlineAddNotes,
  onInlineNotesChange,
  onCustomAddPunch,
  onUndoLog,
}) => (
  <section className="space-y-3 rounded-card border border-border-subtle p-3.5 sm:p-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h4 className="flex items-center gap-2 text-sm font-bold text-ink">
        <Fingerprint className="h-4 w-4 text-ink-muted" aria-hidden />
        <span>جميع الحركات المسجلة في هذا اليوم ({logs.length})</span>
      </h4>
      <Button variant="ghost" size="sm" icon={Plus} onClick={onToggleInlineAdd} aria-expanded={inlineAddOpen}>
        إضافة حركة بوقت مخصص
      </Button>
    </div>

    {inlineAddOpen && (
      <form
        className="grid grid-cols-1 gap-2 rounded-control bg-surface-muted p-3 sm:grid-cols-[8rem_10rem_1fr_auto] sm:items-end"
        onSubmit={e => {
          e.preventDefault();
          onCustomAddPunch();
        }}
      >
        <Field label="الوقت">
          {({ id }) => (
            <Input
              id={id}
              type="time"
              value={inlineAddTime}
              onChange={e => onInlineTimeChange(e.target.value)}
              className="font-mono font-bold tabular-nums"
            />
          )}
        </Field>
        <Field label="النوع">
          {({ id }) => (
            <Select id={id} value={inlineAddType} onChange={e => onInlineTypeChange(e.target.value)}>
              <option value="I">دخول (حضور)</option>
              <option value="O">خروج (انصراف)</option>
            </Select>
          )}
        </Field>
        <Field label="ملاحظات">
          {({ id }) => (
            <MultilineInput
              id={id}
              placeholder="مثال: إذن خروج ميداني..."
              value={inlineAddNotes}
              onChange={e => onInlineNotesChange(e.target.value)}
            />
          )}
        </Field>
        <Button type="submit" icon={Plus}>
          إضافة الحركة
        </Button>
      </form>
    )}

    {logs.length > 0 ? (
      <ul className="max-h-48 space-y-1.5 overflow-y-auto">
        {logs.map((l, idx) => {
          const isMan = l.source === 'manual' || Boolean(l.notes && l.notes.includes('يدو'));
          return (
            <li
              key={l.id || idx}
              className="flex flex-wrap items-center justify-between gap-2 rounded-control bg-surface-muted px-2.5 py-1.5 text-xs"
            >
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-surface-card font-mono text-[10px] font-bold tabular-nums text-ink-muted">
                  {idx + 1}
                </span>
                <span className="rounded-control bg-surface-card px-2 py-0.5 font-mono font-black tabular-nums text-ink">
                  {l.checkTime.slice(11, 19) || l.checkTime.slice(11, 16)}
                </span>
                <span className="font-bold text-ink">{l.checkType === 'O' ? 'خروج (انصراف)' : 'دخول (حضور)'}</span>
                {l.notes && <span className="break-words whitespace-pre-line text-[11px] text-ink-muted">({l.notes})</span>}
              </div>
              <div className="flex shrink-0 items-center gap-1.5">
                {isMan ? <Badge tone="warning">يدوي</Badge> : <Badge tone="info">جهاز ZK</Badge>}
                {isMan && (
                  <IconButton
                    icon={Trash2}
                    size="sm"
                    label="حذف هذه البصمة اليدوية والتراجع"
                    className="text-danger-ink hover:bg-danger-soft hover:text-danger-ink"
                    onClick={() => onUndoLog(l.id)}
                  />
                )}
              </div>
            </li>
          );
        })}
      </ul>
    ) : (
      <p className="rounded-control bg-surface-muted p-4 text-center text-xs text-ink-muted">
        لم تسجل أي حركة بصمة في هذا اليوم
      </p>
    )}
  </section>
);
