import { useCallback, useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { useAuth } from '../../../context/AuthContext';
import { useConfirm } from '../../../context/ConfirmContext';
import { useLetters } from '../../../context/LettersContext';
import { useToast } from '../../../context/ToastContext';
import { useLocalStorage } from '../../../hooks/useLocalStorage';
import { useResponsiveViewMode } from '../../../hooks/useResponsiveViewMode';
import type { ExportFilters } from '../../../components/ui/ExportFilterModal';
import type { LetterSortConfig, LetterSortKey } from '../types';
import {
  buildLetterExportRows,
  filterAndSortLetters,
  filterLettersForExport,
} from '../utils/lettersHelpers';

const ROWS_PER_PAGE = 10;

/** Manages letter registry view mode, sorting, pagination, deletion confirmation, and Excel export. */
export function useLettersList(searchTerm: string) {
  const { hasPermission } = useAuth();
  const { letters, setLetters } = useLetters();
  const toast = useToast();
  const confirm = useConfirm();

  const [currentPage, setCurrentPage] = useState(1);
  const [sortConfig, setSortConfig] = useLocalStorage<LetterSortConfig>('letters_sortConfig', {
    key: 'date',
    direction: 'desc',
  });
  const [viewMode, setViewMode] = useResponsiveViewMode('letters_viewMode', 'table');
  const [showExportModal, setShowExportModal] = useState(false);

  const handleSort = useCallback(
    (key: LetterSortKey) => {
      const direction: 'asc' | 'desc' =
        sortConfig.key === key && sortConfig.direction === 'desc' ? 'asc' : 'desc';
      setSortConfig({ key, direction });
    },
    [setSortConfig, sortConfig],
  );

  const filteredLetters = useMemo(
    () => filterAndSortLetters(letters, searchTerm, sortConfig),
    [letters, searchTerm, sortConfig],
  );

  useEffect(() => {
    setCurrentPage(1);
  }, [searchTerm, sortConfig]);

  const paginatedLetters = useMemo(
    () => filteredLetters.slice((currentPage - 1) * ROWS_PER_PAGE, currentPage * ROWS_PER_PAGE),
    [filteredLetters, currentPage],
  );
  const totalLettersPages = Math.ceil(filteredLetters.length / ROWS_PER_PAGE);

  const handleDeleteLetter = useCallback(
    async (letterId: string) => {
      if (!hasPermission('invoices', 'delete')) {
        toast.error('ليس لديك صلاحية');
        return;
      }
      const ok = await confirm({
        title: 'حذف الرسالة',
        message: 'هل أنت متأكد من حذف هذه الرسالة؟',
        confirmLabel: 'حذف',
        variant: 'danger',
      });
      if (!ok) return;
      setLetters(letters.filter((l) => l.id !== letterId));
      toast.success('تم حذف الرسالة');
    },
    [confirm, hasPermission, letters, setLetters, toast],
  );

  const exportLettersToExcel = useCallback(
    (filters: ExportFilters) => {
      const filteredForExport = filterLettersForExport(filteredLetters, filters);
      const { headers, rows } = buildLetterExportRows(filteredForExport);
      const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
      ws['!dir'] = 'rtl';
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'الرسائل والمخاطبات');
      XLSX.writeFile(
        wb,
        `الرسائل_والمخاطبات_${new Date().toLocaleDateString('en-GB').replace(/\//g, '-')}.xlsx`,
      );
    },
    [filteredLetters],
  );

  return {
    currentPage,
    setCurrentPage,
    rowsPerPage: ROWS_PER_PAGE,
    sortConfig,
    handleSort,
    viewMode,
    setViewMode,
    filteredLetters,
    paginatedLetters,
    totalLettersPages,
    showExportModal,
    setShowExportModal,
    exportLettersToExcel,
    handleDeleteLetter,
  };
}
