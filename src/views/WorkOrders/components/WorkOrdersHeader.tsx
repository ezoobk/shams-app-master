import React from 'react';
import { List, Grid, Database } from 'lucide-react';

export interface WorkOrdersHeaderProps {
  viewMode: 'table' | 'grid';
  onViewModeChange: (mode: 'table' | 'grid') => void;
  onOpenLegacyImportModal: () => void;
}

export const WorkOrdersHeader: React.FC<WorkOrdersHeaderProps> = ({
  viewMode,
  onViewModeChange,
  onOpenLegacyImportModal,
}) => {
  return (
    <div className="flex justify-between items-center mb-6">
      <h1 className="text-2xl font-bold text-slate-800">أوامر التصنيع النشطة</h1>
      <div className="flex items-center gap-3">
        <div className="flex bg-slate-200 p-1 rounded-lg">
          <button
            onClick={() => onViewModeChange('table')}
            className={`p-1.5 rounded-md transition-colors ${
              viewMode === 'table'
                ? 'bg-white shadow-sm text-blue-600'
                : 'text-slate-500 hover:text-slate-700'
            }`}
            title="عرض كجدول"
          >
            <List className="w-4 h-4" />
          </button>
          <button
            onClick={() => onViewModeChange('grid')}
            className={`p-1.5 rounded-md transition-colors ${
              viewMode === 'grid'
                ? 'bg-white shadow-sm text-blue-600'
                : 'text-slate-500 hover:text-slate-700'
            }`}
            title="عرض كبطاقات"
          >
            <Grid className="w-4 h-4" />
          </button>
        </div>
        <button
          onClick={onOpenLegacyImportModal}
          className="bg-slate-800 text-white px-4 py-2 rounded-lg font-bold hover:bg-slate-900 text-sm flex items-center gap-2"
        >
          <Database className="w-4 h-4" /> إدخال أرصدة سابقة (جرد)
        </button>
      </div>
    </div>
  );
};
