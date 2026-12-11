import React from 'react';
import { Calendar, Database, Download, RotateCcw, Trash2 } from 'lucide-react';
import type { BackupItem } from '../types';
import { Button } from '../../../../components/ui/Button';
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
    <div className="p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 gap-3">
      {backups.map((item, idx) => {
        const { dateLabel, timeLabel } = formatBackupDateParts(item.createdAt);
        const restoringThis = isRestoring === item.fileName;

        return (
          <article
            key={item.id}
            className="rounded-card border border-border-subtle bg-surface-card p-4 flex flex-col gap-3 min-w-0"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-start gap-2 min-w-0">
                <span className="text-xs font-semibold text-ink-muted tabular-nums mt-0.5 shrink-0">#{idx + 1}</span>
                <Database className="w-4 h-4 text-brand-primary shrink-0 mt-0.5" aria-hidden="true" />
                <span
                  className="min-w-0 font-mono text-xs font-semibold text-ink break-all"
                  dir="ltr"
                  title={item.fileName}
                >
                  {item.fileName}
                </span>
              </div>
              <BackupTypeBadge type={item.type} />
            </div>

            <div className="flex items-center justify-between gap-2 text-xs rounded-control bg-surface-muted px-3 py-2 flex-wrap">
              <div className="flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-ink-muted shrink-0" aria-hidden="true" />
                <span className="font-semibold text-ink">{dateLabel}</span>
                <span className="text-ink-muted text-[11px]">{timeLabel}</span>
              </div>
              <span className="font-mono font-semibold text-ink tabular-nums whitespace-nowrap" dir="ltr">
                {item.sizeFormatted || '0.0 MB'}
              </span>
            </div>

            <div className="flex items-center justify-between gap-2 flex-wrap">
              <Button
                variant="secondary"
                size="sm"
                icon={Download}
                onClick={() => onExport(item.fileName)}
                title="حفظ باسم / تنزيل النسخة"
              >
                تنزيل
              </Button>
              <div className="flex items-center gap-2 flex-wrap">
                <Button
                  variant="secondary"
                  size="sm"
                  icon={RotateCcw}
                  loading={restoringThis}
                  disabled={!canEdit}
                  onClick={() => onRestore(item)}
                  title="استعادة قاعدة البيانات من هذه النسخة"
                >
                  استعادة
                </Button>
                <Button
                  variant="ghost"
                  size="sm"
                  icon={Trash2}
                  disabled={!canEdit}
                  onClick={() => onDelete(item.fileName)}
                  title="حذف هذا الملف"
                  className="text-danger-ink hover:bg-danger-soft hover:text-danger-ink"
                >
                  حذف
                </Button>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
};
