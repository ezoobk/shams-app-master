import React from 'react';
import { Check, Layers } from 'lucide-react';
import type { HRShift } from '../../../../types';
import { findDualShiftIds } from '../utils/employeesHelpers';
import { Modal } from '../../../../components/ui/Modal';
import { Button } from '../../../../components/ui/Button';
import { ShiftPickList } from './ShiftPickList';

interface BulkShiftModalProps {
  isOpen: boolean;
  selectedCount: number;
  shifts: HRShift[];
  bulkSelectedShiftIds: string[];
  onChangeShiftIds: (next: string[]) => void;
  onClose: () => void;
  onApply: () => void;
}

/** Modal to bulk-assign one or more shifts across selected employees. */
export const BulkShiftModal: React.FC<BulkShiftModalProps> = ({
  isOpen,
  selectedCount,
  shifts,
  bulkSelectedShiftIds,
  onChangeShiftIds,
  onClose,
  onApply,
}) => {
  const totalHours = shifts
    .filter(s => bulkSelectedShiftIds.includes(s.id))
    .reduce((sum, s) => sum + (Number(s.workHours) || 0), 0);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={<span className="tabular-nums">تعيين جدول عمل لـ ({selectedCount}) موظف محدد</span>}
      description="حدد الوردية أو الورديات التي سيتم تطبيقها على الموظفين المحددين"
      closeOnBackdrop={false}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button icon={Check} onClick={onApply}>
            تطبيق وتعيين
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex flex-col justify-between gap-2 rounded-control bg-info-soft p-3 text-xs text-info-ink sm:flex-row sm:items-center">
          <span className="font-medium">هل يعمل الموظفون فترتين (09:00 - 13:00 ثم 14:00 - 18:00)؟</span>
          <Button
            size="sm"
            variant="secondary"
            icon={Layers}
            className="self-start sm:self-auto"
            onClick={() => onChangeShiftIds(findDualShiftIds(shifts))}
          >
            اختيار فترتين تلقائياً
          </Button>
        </div>

        <ShiftPickList
          shifts={shifts}
          selectedIds={bulkSelectedShiftIds}
          onToggle={id =>
            onChangeShiftIds(
              bulkSelectedShiftIds.includes(id)
                ? bulkSelectedShiftIds.filter(x => x !== id)
                : [...bulkSelectedShiftIds, id],
            )
          }
        />

        <div className="flex justify-between border-t border-border-subtle pt-2 text-xs text-ink-muted">
          <span>
            الورديات المحددة: <b className="font-mono tabular-nums text-ink">{bulkSelectedShiftIds.length}</b>
          </span>
          <span>
            إجمالي الساعات: <b className="font-mono tabular-nums text-ink">{totalHours} س / يوم</b>
          </span>
        </div>
      </div>
    </Modal>
  );
};
