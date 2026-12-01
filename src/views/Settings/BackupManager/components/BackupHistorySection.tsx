import React from 'react';
import { Database, Download, FileCheck, RefreshCw, RotateCcw, Trash2 } from 'lucide-react';
import type { BackupItem, ResponsiveViewMode } from '../types';
import { formatBackupDateParts } from '../utils/backupHelpers';
import { BackupHistoryCardsGrid } from './BackupHistoryCardsGrid';
import { BackupTypeBadge } from './BackupTypeBadge';
import { BackupViewModeToggle } from './BackupViewModeToggle';

interface BackupHistorySectionProps {
  backups: BackupItem[];
  isLoading: boolean;
  isCreating: boolean;
  canEdit: boolean;
  isRestoring: string | null;
  viewMode: ResponsiveViewMode;
  onViewModeChange: (mode: ResponsiveViewMode) => void;
  onCreateBackup: () => void;
  onExport: (fileName: string) => void;
  onRestore: (backup: BackupItem) => void;
  onDelete: (fileName: string) => void;
}

export const BackupHistorySection: React.FC<BackupHistorySectionProps> = ({
  backups,
  isLoading,
  isCreating,
  canEdit,
  isRestoring,
  viewMode,
  onViewModeChange,
  onCreateBackup,
  onExport,
  onRestore,
  onDelete,
}) => {
  return (
    <div className="bg-white rounded-xl border border-slate-200 shadow-xs overflow-hidden">
      <div className="p-4 border-b border-slate-200 bg-slate-50/50 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
        <div className="flex items-center gap-2 font-bold text-slate-800 flex-wrap">
          <FileCheck className="w-5 h-5 text-blue-600 shrink-0" />
          <span>سجل ملفات النسخ الاحتياطي المحفوظة</span>
          <span className="text-xs bg-slate-200 text-slate-700 px-2 py-0.5 rounded-full font-mono font-bold tabular-nums">
            {backups.length}
          </span>
        </div>

        <div className="flex items-center gap-3 flex-wrap w-full sm:w-auto justify-between sm:justify-end">
          <div className="text-xs text-slate-500 hidden lg:block">
            تُحفظ النسخ بصيغة <span className="font-mono font-bold text-slate-700">.sqlite</span> المستقلة والمشفرة والجاهزة للاسترجاع الفوري.
          </div>
          <BackupViewModeToggle viewMode={viewMode} onViewModeChange={onViewModeChange} />
        </div>
      </div>

      {isLoading ? (
        <div className="py-12 text-center text-slate-400 px-4">
          <RefreshCw className="w-8 h-8 animate-spin mx-auto mb-2 text-blue-500" />
          <div>جاري فحص وتحديث قائمة النسخ الاحتياطية...</div>
        </div>
      ) : backups.length === 0 ? (
        <div className="py-16 text-center text-slate-400 px-4">
          <Database className="w-12 h-12 mx-auto mb-3 text-slate-300" />
          <div className="text-lg font-bold text-slate-600 mb-1">لا توجد نسخ احتياطية حتى الآن</div>
          <div className="text-xs text-slate-400 max-w-sm mx-auto mb-4">
            اضغط على زر «إنشاء نسخة احتياطية يدوية الآن» لأخذ أول نسخة، أو انتظر حلول موعد النسخ التلقائي.
          </div>
          {canEdit && (
            <button
              type="button"
              onClick={onCreateBackup}
              disabled={isCreating}
              className="min-h-[38px] bg-blue-600 hover:bg-blue-700 text-white px-5 py-2 rounded-lg font-bold text-sm shadow-sm cursor-pointer"
            >
              إنشاء أول نسخة احتياطية
            </button>
          )}
        </div>
      ) : viewMode === 'cards' ? (
        <BackupHistoryCardsGrid
          backups={backups}
          canEdit={canEdit}
          isRestoring={isRestoring}
          onExport={onExport}
          onRestore={onRestore}
          onDelete={onDelete}
        />
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-start text-sm">
            <thead className="bg-slate-100/70 border-b border-slate-200 text-slate-600 font-bold text-xs uppercase">
              <tr>
                <th className="p-3.5 text-center w-12">#</th>
                <th className="p-3.5 text-start">اسم ملف النسخة</th>
                <th className="p-3.5 text-start">تاريخ ووقت الإنشاء</th>
                <th className="p-3.5 text-center">نوع النسخة</th>
                <th className="p-3.5 text-center">الحجم</th>
                <th className="p-3.5 text-center w-48">الإجراءات</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {backups.map((item, idx) => {
                const { dateLabel, timeLabel } = formatBackupDateParts(item.createdAt);
                const restoringThis = isRestoring === item.fileName;

                return (
                  <tr key={item.id} className="hover:bg-slate-50/80 transition-colors">
                    <td className="p-3.5 text-center text-slate-400 font-mono text-xs tabular-nums">
                      {idx + 1}
                    </td>
                    <td className="p-3.5">
                      <div className="flex items-center gap-2 font-mono text-xs font-bold text-slate-800 dir-ltr text-end justify-end">
                        <span className="truncate max-w-md">{item.fileName}</span>
                        <Database className="w-4 h-4 text-blue-600 shrink-0" />
                      </div>
                    </td>
                    <td className="p-3.5 text-slate-600">
                      <div className="font-bold text-xs text-slate-800 tabular-nums">{dateLabel}</div>
                      <div className="text-[11px] text-slate-400 font-mono tabular-nums">{timeLabel}</div>
                    </td>
                    <td className="p-3.5 text-center">
                      <BackupTypeBadge type={item.type} />
                    </td>
                    <td className="p-3.5 text-center font-mono font-bold text-xs text-slate-700 tabular-nums">
                      {item.sizeFormatted}
                    </td>
                    <td className="p-3.5 text-center">
                      <div className="flex items-center justify-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => onExport(item.fileName)}
                          className="min-h-[34px] p-1.5 text-slate-600 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors border border-transparent hover:border-blue-200 cursor-pointer"
                          title="حفظ باسم / تنزيل النسخة"
                        >
                          <Download className="w-4 h-4" />
                        </button>

                        <button
                          type="button"
                          disabled={!canEdit || restoringThis}
                          onClick={() => onRestore(item)}
                          className="min-h-[34px] px-2.5 py-1 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 rounded-lg text-xs font-bold flex items-center gap-1 transition-colors disabled:opacity-50 cursor-pointer"
                          title="استعادة قاعدة البيانات من هذه النسخة"
                        >
                          {restoringThis ? (
                            <span className="animate-spin inline-block w-3.5 h-3.5 border-2 border-amber-800 border-t-transparent rounded-full" />
                          ) : (
                            <RotateCcw className="w-3.5 h-3.5" />
                          )}
                          <span>استعادة</span>
                        </button>

                        <button
                          type="button"
                          disabled={!canEdit}
                          onClick={() => onDelete(item.fileName)}
                          className="min-h-[34px] p-1.5 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-colors border border-transparent hover:border-red-200 disabled:opacity-30 cursor-pointer"
                          title="حذف هذا الملف"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
};
