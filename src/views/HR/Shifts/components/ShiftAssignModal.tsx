import React from 'react';
import { Save } from 'lucide-react';
import type { HREmployee, HRShift } from '../../../../types';
import { Modal } from '../../../../components/ui/Modal';
import { Button } from '../../../../components/ui/Button';

interface ShiftAssignModalProps {
  shift: HRShift | null;
  employees: HREmployee[];
  selectedIds: string[];
  onChangeSelected: (next: string[]) => void;
  onToggleAll: () => void;
  onClose: () => void;
  onSave: () => void;
}

/** Pick which employees follow a work schedule. */
export const ShiftAssignModal: React.FC<ShiftAssignModalProps> = ({
  shift,
  employees,
  selectedIds,
  onChangeSelected,
  onToggleAll,
  onClose,
  onSave,
}) => {
  if (!shift) return null;
  const allSelected = selectedIds.length === employees.length;

  return (
    <Modal
      isOpen
      onClose={onClose}
      size="lg"
      title={
        <span className="break-words">
          تعيين الموظفين لجدول: {shift.name}{' '}
          <span className="font-mono text-sm font-normal tabular-nums text-ink-muted" dir="ltr">
            ({shift.startTime}-{shift.endTime})
          </span>
        </span>
      }
      description="حدد الموظفين الذين سيتم تطبيق هذا الجدول عليهم لاحتساب حضورهم وتأخيرهم"
      closeOnBackdrop={false}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button icon={Save} onClick={onSave}>
            حفظ التعيين
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-control bg-surface-muted px-3 py-2">
          <span className="text-xs font-bold text-ink">
            المحددون حالياً: <span className="font-mono text-sm tabular-nums text-brand-ink">{selectedIds.length}</span> من
            أصل {employees.length}
          </span>
          <Button size="sm" variant="ghost" onClick={onToggleAll}>
            {allSelected ? 'إلغاء تحديد الكل' : 'تحديد جميع الموظفين'}
          </Button>
        </div>

        <div className="grid grid-cols-1 gap-2 md:grid-cols-2">
          {employees.map(emp => {
            const checked = selectedIds.includes(emp.id);
            return (
              <label
                key={emp.id}
                className={`flex cursor-pointer items-center gap-3 rounded-control border p-3 transition-colors focus-within:ring-2 focus-within:ring-brand-soft-strong ${
                  checked ? 'border-brand-primary bg-brand-soft' : 'border-border-subtle bg-surface-card hover:bg-surface-muted'
                }`}
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() =>
                    onChangeSelected(checked ? selectedIds.filter(id => id !== emp.id) : [...selectedIds, emp.id])
                  }
                  className="h-4 w-4 shrink-0 rounded accent-brand-primary"
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-bold text-ink">{emp.name}</span>
                  <span className="flex items-center gap-1 text-[11px] text-ink-muted">
                    <span className="font-mono tabular-nums">بصمة #{emp.badgeNumber || emp.id}</span>
                    <span aria-hidden>•</span>
                    <span>{emp.deptName || 'عام'}</span>
                  </span>
                </span>
              </label>
            );
          })}
        </div>
      </div>
    </Modal>
  );
};
