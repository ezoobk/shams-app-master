import React from 'react';
import { Check, Fingerprint, Pencil, Plus, Trash2, X } from 'lucide-react';
import type { HRAttendanceLog } from '../../../../types';
import { Badge } from '../../../../components/ui/Badge';
import { Button, IconButton } from '../../../../components/ui/Button';
import { Field, Input, MultilineInput, Select } from '../../../../components/ui/Field';
import { controlClasses } from '../../../../components/ui/uiClasses';

export interface DayAttendanceRawLogsSectionProps {
  editingDayLogs: HRAttendanceLog[];
  editingDayDate: string;
  inlineAddOpen: boolean;
  setInlineAddOpen: (open: boolean) => void;
  inlineAddTime: string;
  setInlineAddTime: (time: string) => void;
  inlineAddType: 'I' | 'O';
  setInlineAddType: (type: 'I' | 'O') => void;
  inlineAddNotes: string;
  setInlineAddNotes: (notes: string) => void;
  editingRawLogId: string | null;
  setEditingRawLogId: (id: string | null) => void;
  editingRawLogTime: string;
  setEditingRawLogTime: (time: string) => void;
  onCustomAddPunch: () => void;
  onEditExistingPunch: (logId: string, newTime: string, dateStr: string) => void;
  onDeletePunch: (logId: string) => void;
}

export const DayAttendanceRawLogsSection: React.FC<DayAttendanceRawLogsSectionProps> = ({
  editingDayLogs,
  editingDayDate,
  inlineAddOpen,
  setInlineAddOpen,
  inlineAddTime,
  setInlineAddTime,
  inlineAddType,
  setInlineAddType,
  inlineAddNotes,
  setInlineAddNotes,
  editingRawLogId,
  setEditingRawLogId,
  editingRawLogTime,
  setEditingRawLogTime,
  onCustomAddPunch,
  onEditExistingPunch,
  onDeletePunch,
}) => (
  <section className="space-y-3 border-t border-border-subtle pt-4">
    <div className="flex flex-wrap items-center justify-between gap-2">
      <h4 className="flex items-center gap-2 text-sm font-bold text-ink">
        <Fingerprint className="h-4 w-4 text-ink-muted" aria-hidden />
        جميع حركات البصمة المسجلة في هذا اليوم ({editingDayLogs.length})
      </h4>
      <Button
        variant="ghost"
        size="sm"
        icon={inlineAddOpen ? X : Plus}
        aria-expanded={inlineAddOpen}
        onClick={() => setInlineAddOpen(!inlineAddOpen)}
      >
        {inlineAddOpen ? 'إلغاء الإضافة' : 'إضافة بصمة يدوية مخصصة'}
      </Button>
    </div>

    {inlineAddOpen && (
      <form
        onSubmit={e => {
          e.preventDefault();
          onCustomAddPunch();
        }}
        className="space-y-3 rounded-control bg-surface-muted p-3"
      >
        <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-[8rem_10rem_1fr]">
          <Field label="وقت البصمة">
            {({ id }) => (
              <Input
                id={id}
                type="time"
                value={inlineAddTime}
                onChange={e => setInlineAddTime(e.target.value)}
                className="font-mono font-bold"
              />
            )}
          </Field>
          <Field label="نوع الحركة">
            {({ id }) => (
              <Select id={id} value={inlineAddType} onChange={e => setInlineAddType(e.target.value as 'I' | 'O')}>
                <option value="I">دخول (حضور)</option>
                <option value="O">خروج (انصراف)</option>
              </Select>
            )}
          </Field>
          <Field label="ملاحظات / سبب التعديل">
            {({ id }) => (
              <MultilineInput
                id={id}
                value={inlineAddNotes}
                onChange={e => setInlineAddNotes(e.target.value)}
                placeholder="مثال: نسيان البصمة / إذن عمل خارجي..."
              />
            )}
          </Field>
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="ghost" size="sm" onClick={() => setInlineAddOpen(false)}>
            إلغاء
          </Button>
          <Button type="submit" size="sm" icon={Check}>
            حفظ البصمة
          </Button>
        </div>
      </form>
    )}

    {editingDayLogs.length > 0 ? (
      <ul className="max-h-56 space-y-1.5 overflow-y-auto">
        {editingDayLogs.map((l, idx) => {
          const isMan = l.source === 'manual' || Boolean(l.notes && l.notes.includes('يدو'));
          const isRawEditing = editingRawLogId === l.id;

          return (
            <li
              key={l.id || idx}
              className="flex items-center justify-between gap-2 rounded-control bg-surface-muted px-2.5 py-1.5 text-xs"
            >
              <div className="flex min-w-0 flex-wrap items-center gap-2">
                <Badge tone={l.checkType === 'I' ? 'success' : l.checkType === 'O' ? 'info' : 'danger'}>
                  {l.checkType === 'I' ? 'دخول' : l.checkType === 'O' ? 'خروج' : 'غياب'}
                </Badge>

                {isRawEditing ? (
                  <span className="flex items-center gap-1">
                    <input
                      type="time"
                      aria-label="وقت البصمة الجديد"
                      value={editingRawLogTime}
                      onChange={e => setEditingRawLogTime(e.target.value)}
                      className={controlClasses({ className: 'w-28 text-center font-mono font-bold' })}
                      autoFocus
                    />
                    <IconButton
                      icon={Check}
                      size="sm"
                      variant="primary"
                      label="حفظ"
                      onClick={async () => {
                        onEditExistingPunch(l.id, editingRawLogTime, editingDayDate);
                        setEditingRawLogId(null);
                      }}
                    />
                    <IconButton icon={X} size="sm" label="إلغاء" onClick={() => setEditingRawLogId(null)} />
                  </span>
                ) : (
                  <span className="font-mono font-bold text-ink">{l.checkTime.slice(11, 16)}</span>
                )}

                <span dir="ltr" className="font-mono text-[10px] text-ink-muted">
                  {l.checkTime}
                </span>
                {isMan && <Badge tone="warning">يدوي</Badge>}
                {l.notes && (
                  <span className="max-w-xs truncate text-[11px] text-ink-muted" title={l.notes}>
                    ({l.notes})
                  </span>
                )}
              </div>

              <div className="flex shrink-0 items-center gap-0.5">
                {!isRawEditing && (
                  <IconButton
                    icon={Pencil}
                    size="sm"
                    label="تعديل وقت البصمة"
                    onClick={() => {
                      setEditingRawLogId(l.id);
                      setEditingRawLogTime(l.checkTime.slice(11, 16));
                    }}
                  />
                )}
                <IconButton
                  icon={Trash2}
                  size="sm"
                  label="حذف هذه البصمة"
                  className="text-danger-ink hover:bg-danger-soft hover:text-danger-ink"
                  onClick={() => onDeletePunch(l.id)}
                />
              </div>
            </li>
          );
        })}
      </ul>
    ) : (
      <p className="rounded-control bg-surface-muted p-4 text-center text-xs text-ink-muted">
        لا توجد أي بصمات أو حركات مسجلة لهذا اليوم.
      </p>
    )}
  </section>
);
