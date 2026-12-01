import React from 'react';
import { ArrowDown, ArrowUp, Check, Edit, Trash2, X } from 'lucide-react';
import type { WorksOf } from '../../../types';

interface WorksOfCardsSectionProps {
  worksOf: WorksOf[];
  selectedWorkId: string | null;
  editingWorkId: string | null;
  editWorkName: string;
  setEditWorkName: (val: string) => void;
  canEdit: boolean;
  canDelete: boolean;
  onSelectWork: (id: string) => void;
  onSaveEdit: (id: string) => void;
  onCancelEdit: () => void;
  onStartEdit: (work: WorksOf) => void;
  onMoveUp: (idx: number) => void;
  onMoveDown: (idx: number) => void;
  onDelete: (id: string, name: string) => void;
}

/** Responsive mobile card grid for work sections preserving reorder, select, edit, and delete actions. */
export const WorksOfCardsSection: React.FC<WorksOfCardsSectionProps> = ({
  worksOf,
  selectedWorkId,
  editingWorkId,
  editWorkName,
  setEditWorkName,
  canEdit,
  canDelete,
  onSelectWork,
  onSaveEdit,
  onCancelEdit,
  onStartEdit,
  onMoveUp,
  onMoveDown,
  onDelete,
}) => {
  return (
    <div className="p-3 sm:p-4 grid grid-cols-1 sm:grid-cols-2 gap-3 bg-slate-50/50">
      {worksOf.map((w, idx) => (
        <div
          key={w.id}
          onClick={() => onSelectWork(w.id)}
          className={`bg-white p-4 rounded-xl border shadow-sm transition-all cursor-pointer flex flex-col justify-between gap-3 ${
            selectedWorkId === w.id
              ? 'border-blue-500 ring-2 ring-blue-100 bg-blue-50/30'
              : 'border-slate-200 hover:shadow-md'
          }`}
        >
          <div className="flex items-start justify-between gap-2 min-w-0">
            {editingWorkId === w.id ? (
              <input
                type="text"
                className="w-full p-2 border border-blue-300 rounded-lg outline-none font-bold text-start"
                value={editWorkName}
                onChange={(e) => setEditWorkName(e.target.value)}
                onClick={(e) => e.stopPropagation()}
                autoFocus
              />
            ) : (
              <div className="min-w-0 flex-1">
                <span className="text-[11px] font-mono tabular-nums text-slate-400">#{idx + 1}</span>
                <div className="font-bold text-slate-800 text-base break-words">{w.name}</div>
              </div>
            )}
          </div>

          <div className="pt-2 border-t border-slate-100">
            {editingWorkId === w.id ? (
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onSaveEdit(w.id);
                  }}
                  className="flex-1 min-h-[38px] bg-emerald-100 text-emerald-700 px-3 py-1.5 rounded-lg hover:bg-emerald-200 font-bold text-xs flex items-center justify-center gap-1"
                >
                  <Check className="w-4 h-4" /> حفظ
                </button>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    onCancelEdit();
                  }}
                  className="min-h-[38px] min-w-[38px] bg-slate-100 text-slate-600 px-3 py-1.5 rounded-lg hover:bg-slate-200 flex items-center justify-center"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="flex flex-wrap gap-1.5 justify-end items-center">
                {canEdit && (
                  <>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onMoveUp(idx);
                      }}
                      disabled={idx === 0}
                      className={`min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg ${
                        idx === 0 ? 'text-slate-300 bg-slate-50' : 'text-slate-600 bg-slate-100 hover:bg-slate-200'
                      }`}
                      title="تحريك لأعلى"
                    >
                      <ArrowUp className="w-4 h-4" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onMoveDown(idx);
                      }}
                      disabled={idx === worksOf.length - 1}
                      className={`min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg ${
                        idx === worksOf.length - 1
                          ? 'text-slate-300 bg-slate-50'
                          : 'text-slate-600 bg-slate-100 hover:bg-slate-200'
                      }`}
                      title="تحريك لأسفل"
                    >
                      <ArrowDown className="w-4 h-4" />
                    </button>
                    <button
                      onClick={(e) => {
                        e.stopPropagation();
                        onStartEdit(w);
                      }}
                      className="text-blue-600 bg-blue-50 hover:bg-blue-100 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg"
                      title="تعديل"
                    >
                      <Edit className="w-4 h-4" />
                    </button>
                  </>
                )}
                {canDelete && (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onDelete(w.id, w.name);
                    }}
                    className="text-red-500 bg-red-50 hover:bg-red-100 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg"
                    title="حذف"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
                {!canEdit && !canDelete && (
                  <span className="text-xs text-slate-400">عرض فقط</span>
                )}
              </div>
            )}
          </div>
        </div>
      ))}
    </div>
  );
};
