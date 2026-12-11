import React from 'react';
import { FileSpreadsheet, RefreshCw, ShieldCheck, Trash2 } from 'lucide-react';
import { PageContainer } from '../../components/ui/PageContainer';
import { PageHeader } from '../../components/ui/PageHeader';
import { Button } from '../../components/ui/Button';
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
  return (
    <PageContainer>
      <div className="space-y-4">
        <PageHeader
          title="سجل حركات النظام"
          subtitle="متابعة وتدقيق حركات المستخدمين على النظام من إضافة وتعديل وحذف وطباعة"
          icon={ShieldCheck}
          actions={
            <>
              <Button
                variant="secondary"
                icon={RefreshCw}
                onClick={() => window.location.reload()}
                title="تحديث البيانات"
              >
                تحديث
              </Button>
              <Button
                variant="secondary"
                icon={FileSpreadsheet}
                onClick={vm.handleExportExcel}
                title="تصدير السجل إلى Excel"
              >
                تصدير Excel
              </Button>
              {vm.isAdmin && (
                <Button
                  variant="ghost"
                  icon={Trash2}
                  onClick={() => vm.setShowClearModal(true)}
                  title="تنظيف السجلات القديمة"
                  className="text-danger-ink hover:bg-danger-soft hover:text-danger-ink"
                >
                  تنظيف السجلات
                </Button>
              )}
            </>
          }
        />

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
            onClose={() => {
              // Escape reaches every open dialog; leave the details open while the revert prompt sits on top.
              if (!vm.revertingLog) vm.setInspectLog(null);
            }}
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
