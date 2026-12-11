import React from 'react';
import { Cloud, Plus, RefreshCw, Sliders } from 'lucide-react';
import type { BackupConfig } from '../types';
import { Button } from '../../../../components/ui/Button';
import { Card } from '../../../../components/ui/Card';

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
    <Card className="flex flex-col sm:flex-row justify-between items-stretch sm:items-center gap-3">
      <div className="flex items-center gap-2 flex-wrap">
        <Button icon={Plus} loading={isCreating} disabled={!canEdit} onClick={onCreateBackup} className="flex-1 sm:flex-none">
          {isCreating ? 'جاري النسخ وتكرار الحفظ...' : 'إنشاء نسخة احتياطية يدوية الآن'}
        </Button>
        <Button
          variant="secondary"
          icon={RefreshCw}
          onClick={onRefresh}
          disabled={isLoading}
          title="تحديث قائمة النسخ"
          aria-label="تحديث قائمة النسخ"
          className={isLoading ? '[&>svg]:animate-spin' : ''}
        >
          <span className="hidden sm:inline">تحديث</span>
        </Button>
      </div>

      <div className="flex items-center gap-2 w-full sm:w-auto sm:justify-end flex-wrap">
        <Button variant="secondary" size="sm" icon={Sliders} disabled={!canEdit} onClick={onOpenSchedule}>
          مواعيد النسخ التلقائي
        </Button>
        <Button variant="soft" size="sm" icon={Cloud} disabled={!canEdit} onClick={onOpenGDrive}>
          ربط Google Drive السحابي
          {config.googleDriveCloud?.enabled && (
            <span className="w-2 h-2 rounded-full bg-success-ink" aria-label="مرتبط" role="img" />
          )}
        </Button>
      </div>
    </Card>
  );
};
