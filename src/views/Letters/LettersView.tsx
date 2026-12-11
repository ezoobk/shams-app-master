import { useEffect } from 'react';
import { ExportFilterModal } from '../../components/ui/ExportFilterModal';
import { LegacyLetterImportModal } from './components/LegacyLetterImportModal';
import { LetterEditorForm } from './components/LetterEditorForm';
import { LettersGrid } from './components/LettersGrid';
import { LettersPaginationFooter } from './components/LettersPaginationFooter';
import { LettersTable } from './components/LettersTable';
import { LettersToolbar } from './components/LettersToolbar';
import { useLetterBlockEditor } from './hooks/useLetterBlockEditor';
import { useLettersActions } from './hooks/useLettersActions';
import { useLettersLegacyImport } from './hooks/useLettersLegacyImport';
import { useLettersList } from './hooks/useLettersList';

/** Outbound letters and quotations sub-view orchestrating list/grid registry, block editor, legacy import, and Excel export. */
export const LettersView = ({ searchTerm = '' }: { searchTerm?: string }) => {
  const actions = useLettersActions();
  const list = useLettersList(searchTerm);
  const legacy = useLettersLegacyImport(actions.setIsSaving);
  const blockEditor = useLetterBlockEditor({
    blocks: actions.letterForm.blocks,
    setLetterForm: actions.setLetterForm,
  });

  const { activeTab, isCreating, setIsCreating } = actions;
  const { showLegacyImport, setShowLegacyImport } = legacy;

  useEffect(() => {
    const handler = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (showLegacyImport) setShowLegacyImport(false);
      else if (isCreating && activeTab === 'invoices') setIsCreating(false);
    };
    document.addEventListener('keydown', handler);
    return () => document.removeEventListener('keydown', handler);
  }, [activeTab, isCreating, setIsCreating, setShowLegacyImport, showLegacyImport]);

  const canCreate = actions.hasPermission('invoices', 'create');
  const canEdit = actions.hasPermission('invoices', 'edit');
  const canDelete = actions.hasPermission('invoices', 'delete');

  if (actions.isCreating) {
    return (
      <LetterEditorForm
        letterForm={actions.letterForm}
        setLetterForm={actions.setLetterForm}
        editingLetterId={actions.editingLetterId}
        isSaving={actions.isSaving}
        customers={actions.customers}
        users={actions.users}
        canCreate={canCreate}
        canEdit={canEdit}
        showAddMenu={blockEditor.showAddMenu}
        setShowAddMenu={blockEditor.setShowAddMenu}
        addMenuRef={blockEditor.addMenuRef}
        onAddMenuKeyDown={blockEditor.handleAddMenuKeyDown}
        onAddBlock={blockEditor.addBlock}
        onUpdateBlock={blockEditor.updateBlock}
        onRemoveBlock={blockEditor.removeBlock}
        onMoveBlock={blockEditor.moveBlock}
        onReset={actions.resetLetterForm}
        onSave={() => void actions.handleSave()}
        onSaveAsNew={() => void actions.handleSaveAsNew()}
      />
    );
  }

  return (
    <div>
      <ExportFilterModal
        isOpen={list.showExportModal}
        onClose={() => list.setShowExportModal(false)}
        onExport={list.exportLettersToExcel}
        title="تصدير الرسائل والمخاطبات"
      />
      <LegacyLetterImportModal
        isOpen={legacy.showLegacyImport}
        isSaving={actions.isSaving}
        legacyForm={legacy.legacyForm}
        setLegacyForm={legacy.setLegacyForm}
        legacyAutoId={legacy.legacyAutoId}
        setLegacyAutoId={legacy.setLegacyAutoId}
        onClose={() => legacy.setShowLegacyImport(false)}
        onSave={() => void legacy.handleSaveLegacy()}
      />
      <LettersToolbar
        viewMode={list.viewMode}
        onChangeViewMode={list.setViewMode}
        canCreate={canCreate}
        onOpenLegacyImport={() => legacy.setShowLegacyImport(true)}
        onCreateNew={actions.openNewLetterForm}
      />
      <div className="bg-surface-card rounded-card shadow-card border border-border-subtle overflow-hidden">
        {list.viewMode === 'table' ? (
          <LettersTable
            letters={list.paginatedLetters}
            sortConfig={list.sortConfig}
            onSort={list.handleSort}
            canEdit={canEdit}
            canDelete={canDelete}
            onPrint={(letter) => actions.setPrintData({ type: 'LETTER', data: letter })}
            onEdit={actions.handleEditLetter}
            onDelete={(letterId) => void list.handleDeleteLetter(letterId)}
          />
        ) : (
          <LettersGrid
            letters={list.paginatedLetters}
            canEdit={canEdit}
            canDelete={canDelete}
            onPrint={(letter) => actions.setPrintData({ type: 'LETTER', data: letter })}
            onEdit={actions.handleEditLetter}
            onDelete={(letterId) => void list.handleDeleteLetter(letterId)}
          />
        )}
        <LettersPaginationFooter
          totalCount={list.filteredLetters.length}
          currentPage={list.currentPage}
          rowsPerPage={list.rowsPerPage}
          totalPages={list.totalLettersPages}
          onPageChange={list.setCurrentPage}
          onOpenExportModal={() => list.setShowExportModal(true)}
        />
      </div>
    </div>
  );
};
