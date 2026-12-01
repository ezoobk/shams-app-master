import React from 'react';
import { Calendar, Database, Download, RotateCcw, Trash2 } from 'lucide-react';
import type { BackupItem } from '../types';
import { formatBackupDateParts } from '../utils/backupHelpers';
import { BackupTypeBadge } from './BackupTypeBadge';

interface BackupHistoryCardsGridProps {
  backups: BackupItem[];
  canEdit: boolean;
  isRestoring: string | null;
  onExport: (fileName: string) => void;
  onRestore: (backup: BackupItem) => void;
  onDelete: (fileName: string) => void;
}

export const BackupHistoryCardsGrid: React.FC<BackupHistoryCardsGridProps> = ({
  backups,
  canEdit,
  isRestoring,
  onExport,
  onRestore,
  onDelete,
}) => {
  return (
    <div className="p-3 sm:p-4 grid grid-cols-1 md:grid-cols-2 gap-3">
      {backups.map((item, idx) => {
        const { dateLabel, timeLabel } = formatBackupDateParts(item.createdAt);
        const restoringThis = isRestoring === item.fileName;

        return (
          <div
            key={item.id}
            className="bg-slate-50/70 border border-slate-200 rounded-xl p-3.5 flex flex-col gap-3 min-w-0 hover:border-slate-300 transition-colors"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2 min-w-0">
                <span className="text-xs font-mono font-bold text-slate-400 tabular-nums mt-0.5 shrink-0">
                  #{idx + 1}
                </span>
                <div className="min-w-0">
                  <div
                    className="font-mono text-xs font-bold text-slate-800 break-all dir-ltr text-start flex items-start gap-1.5"
                    title={item.fileName}
                  >
                    <Database className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                    <span>{item.fileName}</span>
                  </div>
                </div>
              </div>
              <BackupTypeBadge type={item.type} />
            </div>

            <div className="flex items-center justify-between gap-2 text-xs text-slate-600 bg-white border border-slate-200 rounded-lg px-3 py-2 flex-wrap">
              <div className="flex items-center gap-1.5 tabular-nums">
                <Calendar className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <span className="font-bold text-slate-800">{dateLabel}</span>
                <span className="text-slate-400 font-mono text-[11px]">{timeLabel}</span>
              </div>
              <span className="font-mono font-bold text-blue-700 tabular-nums">
                {item.sizeFormatted || '0.0 MB'}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
              <button
                type="button"
                onClick={() => onExport(item.fileName)}
                className="min-h-[38px] px-3 py-1.5 text-xs font-bold text-slate-700 bg-white hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-colors border border-slate-200 hover:border-blue-200 flex items-center gap-1.5 cursor-pointer"
                title="حفظ باسم / تنزيل النسخة"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>تنزيل</span>
              </button>

              <div className="flex items-center gap-2 flex-wrap">
                <button
                  type="button"
                  disabled={!canEdit || restoringThis}
                  onClick={() => onRestore(item)}
                  className="min-h-[38px] px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-300 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors disabled:opacity-50 cursor-pointer disabled:cursor-not-allowed"
                  title="استعادة قاعدة البيانات من هذه النسخة"
                >
                  {restoringThis ? (
                    <span className="animate-spin inline-block w-3.5 h-3.5 border-2 border-amber-800 border-t-transparent rounded-full" />
                  ) : (
                    <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>استعادة</span>
                </button>

                <button
                  type="button"
                  disabled={!canEdit}
                  onClick={() => onDelete(item.fileName)}
                  className="min-h-[38px] px-3 py-1.5 text-xs font-bold text-red-600 bg-white hover:bg-red-50 rounded-lg transition-colors border border-red-200 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed flex items-center gap-1"
                  title="حذف هذا الملف"
                >
                  <Trash2 className="w-4 h-4 shrink-0" />
                  <span>حذف</span>
                </button>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
};
