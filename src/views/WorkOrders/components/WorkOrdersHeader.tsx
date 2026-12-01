import React from 'react';
import { List, Grid, Database } from 'lucide-react';
import type { ResponsiveViewMode } from '../../../hooks/useResponsiveViewMode';

export interface WorkOrdersHeaderProps {
  viewMode: ResponsiveViewMode;
  onViewModeChange: (mode: ResponsiveViewMode) => void;
  onOpenLegacyImportModal: () => void;
}

export const WorkOrdersHeader: React.FC<WorkOrdersHeaderProps> = ({
  viewMode,
  onViewModeChange,
  onOpenLegacyImportModal,
}) => {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-6">
      <h1 className="text-xl sm:text-2xl font-bold text-slate-800">أوامر التصنيع النشطة</h1>
      <div className="flex flex-wrap items-center gap-2 sm:gap-3">
        <div className="flex bg-slate-200 p-1 rounded-lg">
          <button
            onClick={() => onViewModeChange('table')}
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
            onClick={() => onViewModeChange('cards')}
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
        <button
          onClick={onOpenLegacyImportModal}
          className="bg-slate-800 text-white px-4 py-2 min-h-[38px] rounded-lg font-bold hover:bg-slate-900 text-sm flex items-center gap-2"
        >
          <Database className="w-4 h-4" /> إدخال أرصدة سابقة (جرد)
        </button>
      </div>
    </div>
  );
};
