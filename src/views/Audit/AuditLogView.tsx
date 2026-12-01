import React, { useEffect } from 'react';
import { FileSpreadsheet, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react';
import { PageContainer } from '../../components/ui/PageContainer';
import { PageHeader } from '../../components/ui/PageHeader';
import { AuditClearModal } from './AuditLog/components/AuditClearModal';
import { AuditFiltersBar } from './AuditLog/components/AuditFiltersBar';
import { AuditInspectModal } from './AuditLog/components/AuditInspectModal';
import { AuditLogCards } from './AuditLog/components/AuditLogCards';
import { AuditLogTable } from './AuditLog/components/AuditLogTable';
import { AuditRevertModal } from './AuditLog/components/AuditRevertModal';
import { AuditStatsCards } from './AuditLog/components/AuditStatsCards';
import { useAuditLogView } from './AuditLog/hooks/useAuditLogView';

export const AuditLogView: React.FC = () => {
  const vm = useAuditLogView();
  const {
    showClearModal,
    setShowClearModal,
    revertingLog,
    setRevertingLog,
    isReverting,
    inspectLog,
    setInspectLog,
  } = vm;

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (showClearModal) setShowClearModal(false);
      else if (revertingLog && !isReverting) setRevertingLog(null);
      else if (inspectLog) setInspectLog(null);
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [
    showClearModal,
    setShowClearModal,
    revertingLog,
    setRevertingLog,
    isReverting,
    inspectLog,
    setInspectLog,
  ]);

  return (
    <PageContainer>
      <div className="space-y-6 animate-in fade-in duration-200">
        <div className="bg-white rounded-2xl shadow-xs border border-slate-200/80 p-6">
          <PageHeader
            title="سجل حركات النظام"
            subtitle="متابعة وتدقيق حركات المستخدمين على النظام من إضافة وتعديل وحذف وطباعة"
            icon={ShieldCheck}
            actions={
              <>
                <button
                  onClick={() => window.location.reload()}
                  className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-slate-700 font-bold text-sm shadow-xs transition-colors"
                  title="تحديث البيانات"
                >
                  <RefreshCw className="w-4 h-4 text-slate-500" />
                  <span>تحديث</span>
                </button>

                <button
                  onClick={vm.handleExportExcel}
                  className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-sm shadow-md transition-colors"
                  title="تصدير السجل إلى Excel"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  <span>تصدير Excel</span>
                </button>

                {vm.isAdmin && (
                  <button
                    onClick={() => vm.setShowClearModal(true)}
                    className="flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 text-red-600 font-bold text-sm transition-colors"
                    title="تنظيف السجلات القديمة"
                  >
                    <Trash2 className="w-4 h-4" />
                    <span>تنظيف السجلات</span>
                  </button>
                )}
              </>
            }
          />
        </div>

        <AuditStatsCards stats={vm.stats} />

        <AuditFiltersBar
          searchQuery={vm.searchQuery}
          selectedAction={vm.selectedAction}
          selectedUser={vm.selectedUser}
          selectedEntity={vm.selectedEntity}
          dateFilter={vm.dateFilter}
          customStartDate={vm.customStartDate}
          customEndDate={vm.customEndDate}
          userOptions={vm.userOptions}
          entityOptions={vm.entityOptions}
          hasActiveFilters={vm.hasActiveFilters}
          viewMode={vm.viewMode}
          onViewModeChange={vm.setViewMode}
          onSearchChange={(val) => {
            vm.setSearchQuery(val);
            vm.setCurrentPage(1);
          }}
          onActionChange={(val) => {
            vm.setSelectedAction(val);
            vm.setCurrentPage(1);
          }}
          onUserChange={(val) => {
            vm.setSelectedUser(val);
            vm.setCurrentPage(1);
          }}
          onEntityChange={(val) => {
            vm.setSelectedEntity(val);
            vm.setCurrentPage(1);
          }}
          onDateFilterChange={(val) => {
            vm.setDateFilter(val);
            vm.setCurrentPage(1);
          }}
          onCustomStartChange={(val) => {
            vm.setCustomStartDate(val);
            vm.setCurrentPage(1);
          }}
          onCustomEndChange={(val) => {
            vm.setCustomEndDate(val);
            vm.setCurrentPage(1);
          }}
          onResetFilters={vm.resetFilters}
        />

        {vm.viewMode === 'table' ? (
          <AuditLogTable
            isLoading={vm.isLoading}
            isAdmin={vm.isAdmin}
            paginatedLogs={vm.paginatedLogs}
            totalFilteredCount={vm.filteredLogs.length}
            currentPage={vm.currentPage}
            rowsPerPage={vm.rowsPerPage}
            totalPages={vm.totalPages}
            onInspect={vm.setInspectLog}
            onRevertClick={vm.openRevertPrompt}
            onPageChange={vm.setCurrentPage}
            onRowsPerPageChange={(rows) => {
              vm.setRowsPerPage(rows);
              vm.setCurrentPage(1);
            }}
          />
        ) : (
          <AuditLogCards
            isLoading={vm.isLoading}
            isAdmin={vm.isAdmin}
            paginatedLogs={vm.paginatedLogs}
            totalFilteredCount={vm.filteredLogs.length}
            currentPage={vm.currentPage}
            rowsPerPage={vm.rowsPerPage}
            totalPages={vm.totalPages}
            onInspect={vm.setInspectLog}
            onRevertClick={vm.openRevertPrompt}
            onPageChange={vm.setCurrentPage}
            onRowsPerPageChange={(rows) => {
              vm.setRowsPerPage(rows);
              vm.setCurrentPage(1);
            }}
          />
        )}

        {vm.inspectLog && (
          <AuditInspectModal
            log={vm.inspectLog}
            isAdmin={vm.isAdmin}
            onClose={() => vm.setInspectLog(null)}
            onRevertClick={vm.openRevertPrompt}
          />
        )}

        {vm.revertingLog && (
          <AuditRevertModal
            revertingLog={vm.revertingLog}
            isReverting={vm.isReverting}
            revertFeedback={vm.revertFeedback}
            onConfirm={vm.handleExecuteRevert}
            onCancel={() => vm.setRevertingLog(null)}
          />
        )}

        {vm.showClearModal && (
          <AuditClearModal
            clearOption={vm.clearOption}
            clearConfirmText={vm.clearConfirmText}
            onChangeOption={vm.setClearOption}
            onChangeConfirmText={vm.setClearConfirmText}
            onConfirm={vm.handleConfirmClear}
            onClose={() => vm.setShowClearModal(false)}
          />
        )}
      </div>
    </PageContainer>
  );
};
