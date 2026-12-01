import React from 'react';
import { Database, Grid, List, Plus } from 'lucide-react';
import type { LetterViewMode } from '../types';

interface LettersToolbarProps {
  viewMode: LetterViewMode;
  onChangeViewMode: (mode: LetterViewMode) => void;
  canCreate: boolean;
  onOpenLegacyImport: () => void;
  onCreateNew: () => void;
}

/** Top action bar containing view-mode toggle and create/legacy-import buttons. */
export const LettersToolbar: React.FC<LettersToolbarProps> = ({
  viewMode,
  onChangeViewMode,
  canCreate,
  onOpenLegacyImport,
  onCreateNew,
}) => {
  return (
    <div className="flex flex-wrap justify-between items-center gap-2 mb-4">
      <div className="flex bg-slate-200 p-1 rounded-lg">
        <button
          onClick={() => onChangeViewMode('table')}
          className={`p-1.5 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-md transition-colors ${
            viewMode === 'table'
              ? 'bg-white shadow-sm text-blue-600'
              : 'text-slate-500 hover:text-slate-700'
          }`}
          title="عرض كجدول"
        >
          <List className="w-4 h-4" />
        </button>
        <button
          onClick={() => onChangeViewMode('cards')}
          className={`p-1.5 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-md transition-colors ${
            viewMode === 'cards'
              ? 'bg-white shadow-sm text-blue-600'
              : 'text-slate-500 hover:text-slate-700'
          }`}
          title="عرض كبطاقات"
        >
          <Grid className="w-4 h-4" />
        </button>
      </div>
      <div className="flex flex-wrap justify-end gap-2">
        {canCreate && (
          <>
            <button
              onClick={onOpenLegacyImport}
              className="bg-slate-800 text-white px-4 py-2 min-h-[38px] rounded-lg font-bold hover:bg-slate-900 text-sm flex items-center gap-2"
            >
              <Database className="w-4 h-4" /> إدراج سجل خارجي
            </button>
            <button
              onClick={onCreateNew}
              className="bg-blue-600 text-white px-4 py-2 min-h-[38px] rounded-lg font-bold hover:bg-blue-700 text-sm flex items-center gap-2"
            >
              <Plus className="w-4 h-4" /> إنشاء رسالة جديدة
            </button>
          </>
        )}
      </div>
    </div>
  );
};
