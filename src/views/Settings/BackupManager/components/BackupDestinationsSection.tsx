import React from 'react';
import { AlertTriangle, Check, Cloud, FolderSync, HardDrive, Layers, Network, Plus, ScanSearch, Trash2, Usb } from 'lucide-react';
import { Badge } from '../../../../components/ui/Badge';
import { Button } from '../../../../components/ui/Button';
import { Card, CardHeader } from '../../../../components/ui/Card';
import type { BackupDestination } from '../types';

interface BackupDestinationsSectionProps {
  destinations: BackupDestination[];
  activeCount: number;
  canEdit: boolean;
  testingDestPath: string | null;
  onDetectGoogleDrive: () => void;
  onOpenAddDestination: () => void;
  onToggleDestination: (destId: string, currentEnabled: boolean) => void;
  onTestDestination: (path: string) => void;
  onDeleteDestination: (destId: string, destName: string) => void;
}

export const BackupDestinationsSection: React.FC<BackupDestinationsSectionProps> = ({
  destinations,
  activeCount,
  canEdit,
  testingDestPath,
  onDetectGoogleDrive,
  onOpenAddDestination,
  onToggleDestination,
  onTestDestination,
  onDeleteDestination,
}) => {
  return (
    <Card>
      <CardHeader
        title={
          <span className="inline-flex flex-wrap items-center gap-2">
            مسارات الحفظ والتكرار المتعددة (Multi-Destinations)
            <Badge tone="brand">
              <span className="tabular-nums">{activeCount}</span> مسارات مفعلة
            </Badge>
          </span>
        }
        description="يقوم النظام تلقائياً بنسخ كل نسخة احتياطية إلى كافة هذه المسارات في نفس اللحظة (هارد ديسك، فلاش USB، ومجلد Google Drive)."
        icon={Layers}
        actions={
          <>
            <Button
              variant="secondary"
              size="sm"
              icon={FolderSync}
              disabled={!canEdit}
              onClick={onDetectGoogleDrive}
              title="إضافة مجلد Google Drive المثبت على الجهاز"
            >
              إضافة مجلد Google Drive
            </Button>
            <Button size="sm" icon={Plus} disabled={!canEdit} onClick={onOpenAddDestination}>
              إضافة مسار حفظ جديد
            </Button>
          </>
        }
      />

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
        {destinations.map((dest) => {
          const isDefault = dest.isDefault;
          const TypeIcon =
            dest.type === 'gdrive_folder'
              ? Cloud
              : dest.type === 'external'
                ? Usb
                : dest.type === 'network'
                  ? Network
                  : HardDrive;
          return (
            <div
              key={dest.id}
              className={`p-3.5 rounded-control border border-border-subtle transition-colors min-w-0 ${
                dest.enabled ? 'bg-surface-muted' : 'bg-surface-muted/50 opacity-60'
              }`}
            >
              <div className="flex items-start justify-between gap-2 mb-2">
                <div className="flex items-center gap-2 min-w-0">
                  <TypeIcon className="w-5 h-5 text-brand-primary shrink-0" aria-hidden="true" />
                  <div className="min-w-0">
                    <div className="font-bold text-sm text-ink flex items-center gap-1.5 flex-wrap">
                      <span className="truncate">{dest.name}</span>
                      {isDefault && <Badge tone="brand">الرئيسي</Badge>}
                    </div>
                    <div className="text-[11px] text-ink-muted">
                      {dest.type === 'gdrive_folder'
                        ? 'Google Drive Sync'
                        : dest.type === 'external'
                          ? 'USB / خارجي'
                          : 'قرص محلي'}
                    </div>
                  </div>
                </div>

                <label
                  className={`flex items-center gap-1.5 text-xs font-semibold shrink-0 min-h-9 ${
                    !canEdit || isDefault ? 'cursor-not-allowed' : 'cursor-pointer'
                  }`}
                >
                  <input
                    type="checkbox"
                    disabled={!canEdit || isDefault}
                    checked={dest.enabled}
                    onChange={() => onToggleDestination(dest.id, dest.enabled)}
                    aria-label={`تفعيل المسار ${dest.name}`}
                    className="w-4 h-4 accent-brand-primary disabled:opacity-50"
                  />
                  <span className={dest.enabled ? 'text-success-ink' : 'text-ink-muted'}>
                    {dest.enabled ? 'مفعل' : 'معطل'}
                  </span>
                </label>
              </div>

              <div
                className="px-2.5 py-2 bg-surface-card rounded-control border border-border-subtle text-xs text-ink-muted break-all mb-2.5"
                dir="auto"
                title={dest.path}
              >
                {dest.path}
              </div>

              <div className="flex items-center justify-between text-xs pt-2 border-t border-border-subtle gap-2 flex-wrap">
                <div className="text-[11px] min-w-0">
                  {dest.lastStatus === 'success' ? (
                    <span className="text-success-ink font-semibold flex items-center gap-1">
                      <Check className="w-3 h-3 shrink-0" aria-hidden="true" /> تم النسخ بنجاح
                    </span>
                  ) : dest.lastStatus ? (
                    <span
                      className="text-danger-ink font-semibold flex items-center gap-1 max-w-[200px]"
                      title={dest.lastStatus}
                    >
                      <AlertTriangle className="w-3 h-3 shrink-0" aria-hidden="true" />
                      <span className="truncate">{dest.lastStatus}</span>
                    </span>
                  ) : (
                    <span className="text-ink-muted">في انتظار أول نسخ</span>
                  )}
                </div>

                <div className="flex items-center gap-1 flex-wrap">
                  <Button
                    variant="ghost"
                    size="sm"
                    icon={ScanSearch}
                    loading={testingDestPath === dest.path}
                    onClick={() => onTestDestination(dest.path)}
                    title="فحص توفر المسار وصلاحية الكتابة"
                  >
                    {testingDestPath === dest.path ? 'فحص...' : 'فحص المسار'}
                  </Button>
                  {!isDefault && canEdit && (
                    <Button
                      variant="ghost"
                      size="sm"
                      icon={Trash2}
                      onClick={() => onDeleteDestination(dest.id, dest.name)}
                      title="إزالة هذا المسار"
                      className="text-danger-ink hover:bg-danger-soft hover:text-danger-ink"
                    >
                      إزالة
                    </Button>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </Card>
  );
};
