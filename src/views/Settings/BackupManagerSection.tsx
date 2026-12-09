import React from 'react';
import { AlertTriangle, CheckCircle2, Lock, X } from 'lucide-react';
import { IconButton } from '../../components/ui/Button';
import { useResponsiveViewMode } from '../../hooks/useResponsiveViewMode';
import { BackupActionsBar } from './BackupManager/components/BackupActionsBar';
import { BackupDestinationsSection } from './BackupManager/components/BackupDestinationsSection';
import { BackupHistorySection } from './BackupManager/components/BackupHistorySection';
import { BackupOverviewCards } from './BackupManager/components/BackupOverviewCards';
import { DestinationModal } from './BackupManager/components/DestinationModal';
import { GDriveCloudModal } from './BackupManager/components/GDriveCloudModal';
import { ScheduleModal } from './BackupManager/components/ScheduleModal';
import { useBackupManager } from './BackupManager/hooks/useBackupManager';

export const BackupManagerSection: React.FC = () => {
  const [viewMode, setViewMode] = useResponsiveViewMode('backup_manager_viewMode', 'table');
  const mgr = useBackupManager();

  return (
    <div className="space-y-6">
      {mgr.isReadOnly && (
        <div className="flex items-start gap-2 rounded-control bg-warning-soft px-4 py-3 text-sm font-semibold text-warning-ink">
          <Lock className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
          <span>حساب الاشتراك في وضع القراءة فقط: يمكنك تنزيل النسخ الاحتياطية الحالية، بينما تم إيقاف الإنشاء والاستعادة والحذف والتعديل.</span>
        </div>
      )}

      {mgr.statusMessage && (
        <div
          role={mgr.statusMessage.type === 'success' ? 'status' : 'alert'}
          className={`flex flex-wrap items-center justify-between gap-3 rounded-control px-4 py-3 ${
            mgr.statusMessage.type === 'success' ? 'bg-success-soft text-success-ink' : 'bg-danger-soft text-danger-ink'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {mgr.statusMessage.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 shrink-0" aria-hidden="true" />
            ) : (
              <AlertTriangle className="w-5 h-5 shrink-0" aria-hidden="true" />
            )}
            <span className="font-semibold text-sm">{mgr.statusMessage.text}</span>
          </div>
          <IconButton icon={X} label="إغلاق" size="sm" onClick={() => mgr.setStatusMessage(null)} className="text-current" />
        </div>
      )}

      <BackupOverviewCards config={mgr.config} stats={mgr.stats} />

      <BackupActionsBar
        canEdit={mgr.canEdit}
        isCreating={mgr.isCreating}
        isLoading={mgr.isLoading}
        config={mgr.config}
        onCreateBackup={mgr.handleCreateBackup}
        onRefresh={mgr.loadData}
        onOpenSchedule={() => mgr.setShowScheduleModal(true)}
        onOpenGDrive={() => mgr.setShowGDriveModal(true)}
      />

      <BackupDestinationsSection
        destinations={mgr.config.destinations || []}
        activeCount={mgr.stats.activeDestinationsCount}
        canEdit={mgr.canEdit}
        testingDestPath={mgr.testingDestPath}
        onDetectGoogleDrive={mgr.handleDetectGoogleDrive}
        onOpenAddDestination={mgr.handleOpenAddDestination}
        onToggleDestination={mgr.handleToggleDestination}
        onTestDestination={mgr.handleTestDestination}
        onDeleteDestination={mgr.handleDeleteDestination}
      />

      <BackupHistorySection
        backups={mgr.backups}
        isLoading={mgr.isLoading}
        isCreating={mgr.isCreating}
        canEdit={mgr.canEdit}
        isRestoring={mgr.isRestoring}
        viewMode={viewMode}
        onViewModeChange={setViewMode}
        onCreateBackup={mgr.handleCreateBackup}
        onExport={mgr.handleExport}
        onRestore={mgr.handleRestore}
        onDelete={mgr.handleDelete}
      />

      <DestinationModal
        isOpen={mgr.showDestinationModal}
        editingDest={mgr.editingDest}
        testingDestPath={mgr.testingDestPath}
        destTestResult={mgr.destTestResult}
        onChangeDest={mgr.setEditingDest}
        onTestDestination={mgr.handleTestDestination}
        onSave={mgr.handleSaveDestination}
        onClose={() => mgr.setShowDestinationModal(false)}
      />

      <GDriveCloudModal
        isOpen={mgr.showGDriveModal}
        gDriveConfig={mgr.gDriveConfig}
        isTestingGDrive={mgr.isTestingGDrive}
        gDriveTestResult={mgr.gDriveTestResult}
        onChangeConfig={mgr.setGDriveConfig}
        onUploadJson={mgr.handleJsonCredentialsUpload}
        onTestConnection={mgr.handleTestGDrive}
        onSave={mgr.handleSaveGDriveConfig}
        onClose={() => mgr.setShowGDriveModal(false)}
      />

      <ScheduleModal
        isOpen={mgr.showScheduleModal}
        config={mgr.config}
        onChangeConfig={mgr.setConfig}
        onSave={mgr.handleSaveSchedule}
        onClose={() => mgr.setShowScheduleModal(false)}
      />
    </div>
  );
};
