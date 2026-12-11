import React from 'react';
import { useTransactionsController } from './Transactions/hooks/useTransactionsController';
import { TransactionsHeaderAndStats } from './Transactions/components/TransactionsHeaderAndStats';
import { TransactionsFilterBar } from './Transactions/components/TransactionsFilterBar';
import { TransactionsTable } from './Transactions/components/TransactionsTable';
import { TransactionsCardsGrid } from './Transactions/components/TransactionsCardsGrid';
import { TransactionFormModal } from './Transactions/components/TransactionFormModal';

export const TransactionsView: React.FC = () => {
  const c = useTransactionsController();
  const canCreate = c.hasPermission('hr', 'create');
  const canEdit = c.hasPermission('hr', 'edit');
  const canDelete = c.hasPermission('hr', 'delete');

  return (
    <div className="space-y-4">
      <TransactionsHeaderAndStats
        selectedMonth={c.selectedMonth}
        onMonthChange={c.setSelectedMonth}
        canCreate={canCreate}
        onCreateNew={c.handleCreateNew}
        isSelectedMonthLocked={c.checkMonthLocked(c.selectedMonth)}
        selectedMonthLockReason={c.checkMonthLockReason(c.selectedMonth)}
        stats={c.stats}
      />

      <TransactionsFilterBar
        searchQuery={c.searchQuery}
        onSearchChange={c.setSearchQuery}
        filterType={c.filterType}
        onFilterTypeChange={c.setFilterType}
        filterEmployeeId={c.filterEmployeeId}
        onFilterEmployeeChange={c.setFilterEmployeeId}
        employees={c.employees}
        viewMode={c.viewMode}
        onViewModeChange={c.setViewMode}
      />

      {c.viewMode === 'table' ? (
        <TransactionsTable
          transactions={c.filteredTransactions}
          isMonthLockedFn={c.checkMonthLocked}
          canEdit={canEdit}
          canDelete={canDelete}
          onEdit={c.handleEdit}
          onDelete={c.handleDelete}
        />
      ) : (
        <TransactionsCardsGrid
          transactions={c.filteredTransactions}
          isMonthLockedFn={c.checkMonthLocked}
          canEdit={canEdit}
          canDelete={canDelete}
          onEdit={c.handleEdit}
          onDelete={c.handleDelete}
        />
      )}

      <TransactionFormModal
        editingTrans={c.editingTrans}
        isNewTrans={c.isNewTrans}
        isSaving={c.isSaving}
        employees={c.employees}
        currentYearMonth={c.currentYearMonth}
        selectableMonths={c.selectableMonths}
        isMonthLockedFn={c.checkMonthLocked}
        getMonthLockReasonFn={c.checkMonthLockReason}
        onChange={c.setEditingTrans}
        onClose={() => c.setEditingTrans(null)}
        onSave={c.handleSaveModal}
      />
    </div>
  );
};
