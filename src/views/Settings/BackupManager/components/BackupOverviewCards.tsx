import React from 'react';
import { Clock, Database, Layers, ShieldCheck } from 'lucide-react';
import type { BackupConfig } from '../types';
import { Badge } from '../../../../components/ui/Badge';
import { StatCard } from '../../../../components/ui/Card';
import { formatBackupDateParts, type BackupSummaryStats } from '../utils/backupHelpers';

interface BackupOverviewCardsProps {
  config: BackupConfig;
  stats: BackupSummaryStats;
}

export const BackupOverviewCards: React.FC<BackupOverviewCardsProps> = ({ config, stats }) => {
  const lastParts = stats.lastBackup ? formatBackupDateParts(stats.lastBackup.createdAt) : null;

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
      <StatCard
        label="النسخ التلقائي"
        icon={Clock}
        value={
          <span className="flex flex-wrap items-center gap-2">
            مرتان يومياً
            <Badge tone={config.autoBackupEnabled ? 'success' : 'neutral'} dot>
              {config.autoBackupEnabled ? 'نشط ومجدول' : 'معطل'}
            </Badge>
          </span>
        }
        note={
          <>
            المواعيد: <span dir="ltr">{config.time1 || '12:00'}</span> ظهراً |{' '}
            <span dir="ltr">{config.time2 || '18:00'}</span> مساءً
          </>
        }
      />
      <StatCard
        label="مسارات الحفظ النشطة"
        icon={Layers}
        value={`${stats.activeDestinationsCount} مسارات حفظ`}
        note={
          <span className="flex flex-wrap items-center gap-1.5">
            تكرار متزامن في عدة أماكن
            {config.googleDriveCloud?.enabled && <Badge tone="info">+ Google Drive Cloud</Badge>}
          </span>
        }
      />
      <StatCard
        label="آخر نسخة تم حفظها"
        icon={ShieldCheck}
        value={
          stats.lastBackup && lastParts ? (
            <span className="block truncate text-base" title={stats.lastBackup.fileName}>
              {lastParts.dateLabel}
            </span>
          ) : (
            <span className="text-sm text-ink-muted">لا توجد نسخ سابقة بعد</span>
          )
        }
        note={
          stats.lastBackup && lastParts ? (
            <>
              {lastParts.shortTimeLabel}{' '}
              <span className="font-semibold text-ink whitespace-nowrap" dir="ltr">
                ({stats.lastBackup.sizeFormatted})
              </span>
            </>
          ) : undefined
        }
      />
      <StatCard
        label="إجمالي النسخ بالمجلد الرئيسي"
        icon={Database}
        value={`${stats.totalCount} نسخة`}
        note={
          <>
            المساحة المستهلكة:{' '}
            <span className="font-semibold text-ink whitespace-nowrap" dir="ltr">
              {stats.totalFormatted}
            </span>
          </>
        }
      />
    </div>
  );
};
