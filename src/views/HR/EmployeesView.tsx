import React from 'react';
import { useDirectZkSync } from '../../hooks/useDirectZkSync';
import { useEmployeesController } from './Employees/hooks/useEmployeesController';
import { EmployeesHeader } from './Employees/components/EmployeesHeader';
import { EmployeesStatsGrid } from './Employees/components/EmployeesStatsGrid';
import { EmployeesFilterBar } from './Employees/components/EmployeesFilterBar';
import { EmployeesBulkToolbar } from './Employees/components/EmployeesBulkToolbar';
import { EmployeesTable } from './Employees/components/EmployeesTable';
import { EmployeesCardsGrid } from './Employees/components/EmployeesCardsGrid';
import { EmployeeFormModal } from './Employees/components/EmployeeFormModal';
import { BulkShiftModal } from './Employees/components/BulkShiftModal';

export const EmployeesView: React.FC = () => {
  const c = useEmployeesController();
  const directZkSync = useDirectZkSync();
  const canSync = directZkSync && c.hasPermission('hr', 'sync');
  const canCreate = c.hasPermission('hr', 'create');
  const canEdit = c.hasPermission('hr', 'edit');
  const canDelete = c.hasPermission('hr', 'delete');

  return (
    <div className="space-y-4">
      <EmployeesHeader
        canSync={canSync}
        canCreate={canCreate}
        isSyncing={c.isSyncing}
        onMatchActive={c.handleMatchActive}
        onSyncEmployees={() => c.triggerSync({ syncEmployees: true })}
        onCreateNew={c.handleCreateNew}
        viewMode={c.viewMode}
        onViewModeChange={c.setViewMode}
      />

      <EmployeesStatsGrid stats={c.stats} />

      <EmployeesFilterBar
        searchQuery={c.searchQuery}
        onSearchChange={c.setSearchQuery}
        selectedZkLink={c.selectedZkLink}
        onZkLinkChange={c.setSelectedZkLink}
        stats={c.stats}
        selectedDept={c.selectedDept}
        onDeptChange={c.setSelectedDept}
        departments={c.departments}
        selectedSalaryType={c.selectedSalaryType}
        onSalaryTypeChange={c.setSelectedSalaryType}
      />

      <EmployeesBulkToolbar
        selectedCount={c.selectedIds.length}
        canEdit={canEdit}
        canDelete={canDelete}
        onOpenBulkShift={() => {
          c.setBulkSelectedShiftIds([]);
          c.setShowBulkShiftModal(true);
        }}
        onBulkDelete={c.handleBulkDelete}
        onClearSelection={() => c.setSelectedIds([])}
      />

      {c.viewMode === 'table' ? (
        <EmployeesTable
          employees={c.filteredEmployees}
          selectedIds={c.selectedIds}
          getEmployeeShifts={c.getEmployeeShifts}
          canEdit={canEdit}
          canDelete={canDelete}
          onToggleSelectAll={c.handleToggleSelectAll}
          onToggleSelectOne={c.handleToggleSelectOne}
          onEdit={c.handleEdit}
          onDelete={c.handleDelete}
        />
      ) : (
        <EmployeesCardsGrid
          employees={c.filteredEmployees}
          selectedIds={c.selectedIds}
          getEmployeeShifts={c.getEmployeeShifts}
          canEdit={canEdit}
          canDelete={canDelete}
          onToggleSelectOne={c.handleToggleSelectOne}
          onEdit={c.handleEdit}
          onDelete={c.handleDelete}
        />
      )}

      <EmployeeFormModal
        editingEmp={c.editingEmp}
        isNewEmp={c.isNewEmp}
        employeesCount={c.employees.length}
        shifts={c.shifts}
        onChange={c.setEditingEmp}
        onClose={() => c.setEditingEmp(null)}
        onSave={c.handleSaveModal}
      />

      <BulkShiftModal
        isOpen={c.showBulkShiftModal}
        selectedCount={c.selectedIds.length}
        shifts={c.shifts}
        bulkSelectedShiftIds={c.bulkSelectedShiftIds}
        onChangeShiftIds={c.setBulkSelectedShiftIds}
        onClose={() => c.setShowBulkShiftModal(false)}
        onApply={c.handleBulkAssignShifts}
      />
    </div>
  );
};
