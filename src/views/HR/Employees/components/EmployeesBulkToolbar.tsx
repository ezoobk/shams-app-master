import React from 'react';
import { Clock, Trash2, X } from 'lucide-react';
import { Badge } from '../../../../components/ui/Badge';
import { Button } from '../../../../components/ui/Button';

interface EmployeesBulkToolbarProps {
  selectedCount: number;
  canEdit: boolean;
  canDelete: boolean;
  onOpenBulkShift: () => void;
  onBulkDelete: () => void;
  onClearSelection: () => void;
}

/** Contextual toolbar shown when 1+ employees are selected for bulk shift assignment or deletion. */
export const EmployeesBulkToolbar: React.FC<EmployeesBulkToolbarProps> = ({
  selectedCount,
  canEdit,
  canDelete,
  onOpenBulkShift,
  onBulkDelete,
  onClearSelection,
}) => {
  if (selectedCount === 0) return null;

  return (
    <div
      role="region"
      aria-label="إجراءات الموظفين المحددين"
      className="flex flex-col justify-between gap-3 rounded-card bg-brand-soft p-3 sm:flex-row sm:items-center"
    >
      <div className="flex flex-wrap items-center gap-2">
        <Badge tone="brand">
          <span className="tabular-nums">تم تحديد {selectedCount} موظف</span>
        </Badge>
        <span className="hidden text-xs text-brand-ink sm:inline">
          يمكنك حذف الموظفين المحددين دفعة واحدة أو إلغاء التحديد
        </span>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        {canEdit && (
          <Button
            size="sm"
            icon={Clock}
            onClick={onOpenBulkShift}
            title="تعيين جدول عمل أو وردية مخصصة للموظفين المحددين"
          >
            تعيين جدول عمل ({selectedCount})
          </Button>
        )}
        {canDelete && (
          <Button size="sm" variant="danger" icon={Trash2} onClick={onBulkDelete}>
            حذف ({selectedCount}) موظف
          </Button>
        )}
        <Button size="sm" variant="ghost" icon={X} onClick={onClearSelection}>
          إلغاء التحديد
        </Button>
      </div>
    </div>
  );
};
