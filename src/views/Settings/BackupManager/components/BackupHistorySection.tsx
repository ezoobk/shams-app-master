import React from 'react';
import { Database, Download, FileCheck, Plus, RefreshCw, RotateCcw, Trash2 } from 'lucide-react';
import { Badge } from '../../../../components/ui/Badge';
import { Button, IconButton } from '../../../../components/ui/Button';
import { Card, CardHeader } from '../../../../components/ui/Card';
import { EmptyState } from '../../../../components/ui/EmptyState';
import type { BackupItem, ResponsiveViewMode } from '../types';
import { formatBackupDateParts } from '../utils/backupHelpers';
import { BackupHistoryCardsGrid } from './BackupHistoryCardsGrid';
import { BackupTypeBadge } from './BackupTypeBadge';
import { BackupViewModeToggle } from './BackupViewModeToggle';

const TH = 'py-2.5 px-3 text-start text-xs font-semibold text-ink-muted whitespace-nowrap';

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
    <Card flush>
      <CardHeader
        divided
        title={
          <span className="inline-flex flex-wrap items-center gap-2">
            سجل ملفات النسخ الاحتياطي المحفوظة
            <Badge tone="neutral">
              <span className="tabular-nums">{backups.length}</span>
            </Badge>
          </span>
        }
        description={
          <>
            تُحفظ النسخ بصيغة{' '}
            <span className="font-mono font-semibold text-ink" dir="ltr">
              .sqlite
            </span>{' '}
            المستقلة والمشفرة والجاهزة للاسترجاع الفوري.
          </>
        }
        icon={FileCheck}
        actions={<BackupViewModeToggle viewMode={viewMode} onViewModeChange={onViewModeChange} />}
      />

      {isLoading ? (
        <div className="flex items-center justify-center gap-2 py-12 text-sm text-ink-muted" role="status">
          <RefreshCw className="w-4 h-4 animate-spin" aria-hidden="true" />
          جاري فحص وتحديث قائمة النسخ الاحتياطية...
        </div>
      ) : backups.length === 0 ? (
        <div className="p-4 sm:p-5">
          <EmptyState
            icon={Database}
            title="لا توجد نسخ احتياطية حتى الآن"
            description="اضغط على زر «إنشاء نسخة احتياطية يدوية الآن» لأخذ أول نسخة، أو انتظر حلول موعد النسخ التلقائي."
            action={
              canEdit ? (
                <Button icon={Plus} onClick={onCreateBackup} disabled={isCreating}>
                  إنشاء أول نسخة احتياطية
                </Button>
              ) : undefined
            }
          />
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
        <div className="relative overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-surface-muted">
              <tr>
                <th className={`${TH} text-center w-12`}>#</th>
                <th className={TH}>اسم ملف النسخة</th>
                <th className={TH}>تاريخ ووقت الإنشاء</th>
                <th className={TH}>نوع النسخة</th>
                <th className={TH}>الحجم</th>
                <th className={TH}>
                  <span className="sr-only">الإجراءات</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {backups.map((item, idx) => {
                const { dateLabel, timeLabel } = formatBackupDateParts(item.createdAt);
                const restoringThis = isRestoring === item.fileName;

                return (
                  <tr key={item.id} className="hover:bg-surface-muted/60 transition-colors">
                    <td className="py-3 px-3 text-center text-ink-muted text-xs tabular-nums">{idx + 1}</td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-2 min-w-0">
                        <Database className="w-4 h-4 text-brand-primary shrink-0" aria-hidden="true" />
                        <span
                          className="font-mono text-xs font-semibold text-ink truncate max-w-md"
                          dir="ltr"
                          title={item.fileName}
                        >
                          {item.fileName}
                        </span>
                      </div>
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      <div className="font-semibold text-xs text-ink">{dateLabel}</div>
                      <div className="text-[11px] text-ink-muted">{timeLabel}</div>
                    </td>
                    <td className="py-3 px-3">
                      <BackupTypeBadge type={item.type} />
                    </td>
                    <td className="py-3 px-3 font-mono font-semibold text-xs text-ink tabular-nums whitespace-nowrap">
                      <span dir="ltr">{item.sizeFormatted}</span>
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center justify-end gap-1">
                        <IconButton
                          icon={Download}
                          label={`تنزيل ${item.fileName}`}
                          size="sm"
                          onClick={() => onExport(item.fileName)}
                        />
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
                        <IconButton
                          icon={Trash2}
                          label={`حذف ${item.fileName}`}
                          size="sm"
                          disabled={!canEdit}
                          onClick={() => onDelete(item.fileName)}
                          className="text-danger-ink hover:bg-danger-soft hover:text-danger-ink"
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
};
