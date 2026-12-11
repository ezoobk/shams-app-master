import React from 'react';
import { ChevronLeft } from 'lucide-react';
import type { WorksOf } from '../../../types';
import { Input } from '../../../components/ui/Field';
import { WorksOfRowActions } from './WorksOfRowActions';

interface WorksOfCardsSectionProps {
  worksOf: WorksOf[];
  selectedWorkId: string | null;
  editingWorkId: string | null;
  editWorkName: string;
  setEditWorkName: (val: string) => void;
  canEdit: boolean;
  canDelete: boolean;
  /** Item count per section, shown on each card. */
  itemCountOf: (workId: string) => number;
  onSelectWork: (id: string) => void;
  onSaveEdit: (id: string) => void;
  onCancelEdit: () => void;
  onStartEdit: (work: WorksOf) => void;
  onMoveUp: (idx: number) => void;
  onMoveDown: (idx: number) => void;
  onDelete: (id: string, name: string) => void;
}

/** Card grid for work sections: pick one to see its items, plus reorder, edit and delete. */
export const WorksOfCardsSection: React.FC<WorksOfCardsSectionProps> = ({
  worksOf,
  selectedWorkId,
  editingWorkId,
  editWorkName,
  setEditWorkName,
  canEdit,
  canDelete,
  itemCountOf,
  onSelectWork,
  onSaveEdit,
  onCancelEdit,
  onStartEdit,
  onMoveUp,
  onMoveDown,
  onDelete,
}) => (
  <div className="p-3 sm:p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
    {worksOf.map((w, idx) => {
      const selected = selectedWorkId === w.id;
      const editing = editingWorkId === w.id;
      return (
        <article
          key={w.id}
          className={`bg-surface-card rounded-card border p-3 flex flex-col gap-3 transition-colors ${
            selected ? 'border-brand-primary ring-1 ring-brand-primary' : 'border-border-subtle'
          }`}
        >
          {editing ? (
            <Input
              type="text"
              aria-label="اسم القسم"
              value={editWorkName}
              onChange={(e) => setEditWorkName(e.target.value)}
              autoFocus
            />
          ) : (
            <button
              type="button"
              aria-pressed={selected}
              onClick={() => onSelectWork(w.id)}
              className="flex items-center justify-between gap-2 text-start rounded-control -m-1 p-1 hover:bg-surface-muted focus-visible:outline-2 focus-visible:outline-brand-primary"
            >
              <span className="min-w-0">
                <span className="block text-xs font-mono tabular-nums text-ink-muted">#{idx + 1}</span>
                <span className="block font-bold text-ink text-base break-words">{w.name}</span>
                <span className="block text-xs text-ink-muted">{itemCountOf(w.id)} بنود</span>
              </span>
              <ChevronLeft className={`w-4 h-4 shrink-0 ${selected ? 'text-brand-primary' : 'text-ink-muted'}`} aria-hidden="true" />
            </button>
          )}
          <div className="pt-3 border-t border-border-subtle">
            <WorksOfRowActions
              name={w.name}
              index={idx}
              count={worksOf.length}
              editing={editing}
              canEdit={canEdit}
              canDelete={canDelete}
              wideSave
              onMoveUp={() => onMoveUp(idx)}
              onMoveDown={() => onMoveDown(idx)}
              onStartEdit={() => onStartEdit(w)}
              onSaveEdit={() => onSaveEdit(w.id)}
              onCancelEdit={onCancelEdit}
              onDelete={() => onDelete(w.id, w.name)}
            />
          </div>
        </article>
      );
    })}
  </div>
);
