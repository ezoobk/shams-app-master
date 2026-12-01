import React from 'react';
import { Cloud, Plus, RefreshCw, Sliders } from 'lucide-react';
import type { BackupConfig } from '../types';

interface BackupActionsBarProps {
  canEdit: boolean;
  isCreating: boolean;
  isLoading: boolean;
  config: BackupConfig;
  onCreateBackup: () => void;
  onRefresh: () => void;
  onOpenSchedule: () => void;
  onOpenGDrive: () => void;
}

export const BackupActionsBar: React.FC<BackupActionsBarProps> = ({
  canEdit,
  isCreating,
  isLoading,
  config,
  onCreateBackup,
  onRefresh,
  onOpenSchedule,
  onOpenGDrive,
}) => {
  return (
    <div className="bg-white p-4 rounded-xl border border-slate-200 shadow-xs flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3">
      <div className="flex items-center gap-2 flex-wrap">
        <button
          type="button"
          disabled={!canEdit || isCreating}
          onClick={onCreateBackup}
          className="min-h-[38px] bg-blue-600 hover:bg-blue-700 disabled:bg-blue-300 text-white px-4 py-2 rounded-lg font-bold text-sm shadow-md flex items-center justify-center gap-2 transition-colors cursor-pointer disabled:cursor-not-allowed flex-1 sm:flex-none"
        >
          {isCreating ? (
            <span className="animate-spin inline-block w-4 h-4 border-2 border-white border-t-transparent rounded-full" />
          ) : (
            <Plus className="w-4 h-4 shrink-0" />
          )}
          <span>{isCreating ? 'جاري النسخ وتكرار الحفظ...' : 'إنشاء نسخة احتياطية يدوية الآن'}</span>
        </button>

        <button
          type="button"
          onClick={onRefresh}
          disabled={isLoading}
          className="min-h-[38px] bg-slate-100 hover:bg-slate-200 text-slate-700 px-3.5 py-2 rounded-lg font-bold text-sm border border-slate-200 flex items-center gap-1.5 transition-colors cursor-pointer"
          title="تحديث قائمة النسخ"
        >
          <RefreshCw className={`w-4 h-4 ${isLoading ? 'animate-spin text-blue-600' : ''}`} />
          <span className="hidden sm:inline">تحديث</span>
        </button>
      </div>

      <div className="flex items-center gap-2 w-full sm:w-auto sm:justify-end flex-wrap">
        <button
          type="button"
          disabled={!canEdit}
          onClick={onOpenSchedule}
          className="min-h-[38px] bg-slate-50 hover:bg-slate-100 text-slate-700 border border-slate-300 px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
        >
          <Sliders className="w-3.5 h-3.5 text-slate-500 shrink-0" />
          <span>مواعيد النسخ التلقائي</span>
        </button>

        <button
          type="button"
          disabled={!canEdit}
          onClick={onOpenGDrive}
          className="min-h-[38px] bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 px-3.5 py-2 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors cursor-pointer disabled:opacity-50"
        >
          <Cloud className="w-3.5 h-3.5 text-blue-600 shrink-0" />
          <span>ربط Google Drive السحابي</span>
          {config.googleDriveCloud?.enabled && <span className="w-2 h-2 rounded-full bg-emerald-500" />}
        </button>
      </div>
    </div>
  );
};
