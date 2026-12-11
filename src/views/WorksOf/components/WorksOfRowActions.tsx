import React from 'react';
import { ArrowDown, ArrowUp, Check, Edit, Trash2, X } from 'lucide-react';
import { Button, IconButton } from '../../../components/ui/Button';

interface WorksOfRowActionsProps {
  /** Name of the section or item, used in the buttons' accessible labels. */
  name: string;
  index: number;
  count: number;
  editing: boolean;
  canEdit: boolean;
  canDelete: boolean;
  onMoveUp: () => void;
  onMoveDown: () => void;
  onStartEdit: () => void;
  onSaveEdit: () => void;
  onCancelEdit: () => void;
  onDelete: () => void;
  /** Cards show a labelled save button; table rows stay icon-only. */
  wideSave?: boolean;
}

/** Reorder / edit / delete buttons shared by work sections and their items, in tables and cards. */
export const WorksOfRowActions: React.FC<WorksOfRowActionsProps> = ({
  name,
  index,
  count,
  editing,
  canEdit,
  canDelete,
  onMoveUp,
  onMoveDown,
  onStartEdit,
  onSaveEdit,
  onCancelEdit,
  onDelete,
  wideSave = false,
}) => {
  if (editing) {
    return (
      <div className="flex gap-1 justify-center">
        {wideSave ? (
          <Button size="sm" icon={Check} onClick={onSaveEdit} className="flex-1">
            حفظ
          </Button>
        ) : (
          <IconButton icon={Check} size="sm" variant="primary" label={`حفظ ${name}`} onClick={onSaveEdit} />
        )}
        <IconButton icon={X} size="sm" variant="secondary" label="إلغاء التعديل" onClick={onCancelEdit} />
      </div>
    );
  }
  return (
    <div className="flex gap-1 justify-center items-center">
      {canEdit && (
        <>
          <IconButton icon={ArrowUp} size="sm" label={`تحريك ${name} لأعلى`} disabled={index === 0} onClick={onMoveUp} />
          <IconButton icon={ArrowDown} size="sm" label={`تحريك ${name} لأسفل`} disabled={index === count - 1} onClick={onMoveDown} />
          <IconButton icon={Edit} size="sm" label={`تعديل ${name}`} onClick={onStartEdit} />
        </>
      )}
      {canDelete && (
        <IconButton
          icon={Trash2}
          size="sm"
          label={`حذف ${name}`}
          onClick={onDelete}
          className="text-danger-ink hover:bg-danger-soft hover:text-danger-ink"
        />
      )}
      {!canEdit && !canDelete && <span className="text-xs text-ink-muted">عرض فقط</span>}
    </div>
  );
};
