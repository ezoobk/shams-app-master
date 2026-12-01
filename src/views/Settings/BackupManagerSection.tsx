import React from 'react';
import { AlertTriangle, CheckCircle2, Lock } from 'lucide-react';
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
    <div className="space-y-6 animate-in fade-in duration-200">
      {mgr.isReadOnly && (
        <div className="p-3.5 rounded-xl border border-amber-200 bg-amber-50 text-amber-900 flex items-center gap-2 text-xs sm:text-sm font-bold">
          <Lock className="w-4 h-4 shrink-0 text-amber-700" />
          <span>حساب الاشتراك في وضع القراءة فقط: يمكنك تنزيل النسخ الاحتياطية الحالية، بينما تم إيقاف الإنشاء والاستعادة والحذف والتعديل.</span>
        </div>
      )}

      {mgr.statusMessage && (
        <div
          className={`p-4 rounded-xl border flex items-center justify-between gap-3 shadow-md transition-all flex-wrap ${
            mgr.statusMessage.type === 'success'
              ? 'bg-emerald-50 border-emerald-200 text-emerald-800'
              : 'bg-red-50 border-red-200 text-red-800'
          }`}
        >
          <div className="flex items-center gap-2 min-w-0">
            {mgr.statusMessage.type === 'success' ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
            ) : (
              <AlertTriangle className="w-5 h-5 text-red-600 shrink-0" />
            )}
            <span className="font-bold text-sm">{mgr.statusMessage.text}</span>
          </div>
          <button
            type="button"
            onClick={() => mgr.setStatusMessage(null)}
            className="min-h-[34px] text-xs font-bold px-2.5 py-1 bg-white/70 hover:bg-white rounded border transition-colors cursor-pointer"
          >
            إغلاق
          </button>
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
