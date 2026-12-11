import { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import { useAuditLog, type AuditLogEntry } from '../../../../context/AuditLogContext';
import { useAuth } from '../../../../context/AuthContext';
import { useToast } from '../../../../context/ToastContext';
import { useResponsiveViewMode } from '../../../../hooks/useResponsiveViewMode';
import type { AuditDatePreset, AuditRevertFeedback } from '../types';
import {
  buildAuditExportRows,
  computeAuditStats,
  extractEntityOptions,
  extractUserOptions,
  filterAuditLogs,
} from '../utils/auditLogHelpers';

export function useAuditLogView() {
  const { logs, isLoading, clearLogs, revertAction } = useAuditLog();
  const { users, currentUser } = useAuth();
  const toast = useToast();

  // Filters & pagination state
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedAction, setSelectedAction] = useState<string>('all');
  const [selectedUser, setSelectedUser] = useState<string>('all');
  const [selectedEntity, setSelectedEntity] = useState<string>('all');
  const [dateFilter, setDateFilter] = useState<AuditDatePreset>('all');
  const [customStartDate, setCustomStartDate] = useState('');
  const [customEndDate, setCustomEndDate] = useState('');
  const [currentPage, setCurrentPage] = useState(1);
  const [rowsPerPage, setRowsPerPage] = useState(25);
  const [viewMode, setViewMode] = useResponsiveViewMode('audit_log_viewMode', 'table');

  // Modal states
  const [inspectLog, setInspectLog] = useState<AuditLogEntry | null>(null);
  const [showClearModal, setShowClearModal] = useState(false);
  const [clearOption, setClearOption] = useState<'30' | '90' | 'all'>('30');
  const [clearConfirmText, setClearConfirmText] = useState('');

  // Revert state
  const [revertingLog, setRevertingLog] = useState<AuditLogEntry | null>(null);
  const [isReverting, setIsReverting] = useState(false);
  const [revertFeedback, setRevertFeedback] = useState<AuditRevertFeedback | null>(null);

  const entityOptions = useMemo(() => extractEntityOptions(logs), [logs]);
  const userOptions = useMemo(() => extractUserOptions(logs, users), [logs, users]);

  const filteredLogs = useMemo(
    () =>
      filterAuditLogs(logs, {
        searchQuery,
        selectedAction,
        selectedUser,
        selectedEntity,
        dateFilter,
        customStartDate,
        customEndDate,
      }),
    [logs, searchQuery, selectedAction, selectedUser, selectedEntity, dateFilter, customStartDate, customEndDate]
  );

  const stats = useMemo(() => computeAuditStats(filteredLogs), [filteredLogs]);

  const totalPages = Math.ceil(filteredLogs.length / rowsPerPage) || 1;
  const paginatedLogs = useMemo(() => {
    const start = (currentPage - 1) * rowsPerPage;
    return filteredLogs.slice(start, start + rowsPerPage);
  }, [filteredLogs, currentPage, rowsPerPage]);

  const hasActiveFilters = Boolean(
    searchQuery ||
      selectedAction !== 'all' ||
      selectedUser !== 'all' ||
      selectedEntity !== 'all' ||
      dateFilter !== 'all'
  );

  const resetFilters = () => {
    setSearchQuery('');
    setSelectedAction('all');
    setSelectedUser('all');
    setSelectedEntity('all');
    setDateFilter('all');
    setCustomStartDate('');
    setCustomEndDate('');
    setCurrentPage(1);
  };

  const handleExportExcel = () => {
    if (filteredLogs.length === 0) {
      toast.warning('لا توجد بيانات لتصديرها.');
      return;
    }
    const rows = buildAuditExportRows(filteredLogs);
    const worksheet = XLSX.utils.json_to_sheet(rows);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'سجل الحركات');
    XLSX.writeFile(
      workbook,
      `سجل_حركات_النظام_${new Date().toLocaleDateString('en-GB').replace(/\//g, '-')}.xlsx`
    );
  };

  const handleConfirmClear = async () => {
    if (clearOption === 'all') {
      if (clearConfirmText.trim() !== 'تأكيد') {
        toast.warning('يرجى كتابة كلمة (تأكيد) لتأكيد مسح كافة السجلات');
        return;
      }
      await clearLogs();
    } else if (clearOption === '30') {
      await clearLogs(30);
    } else if (clearOption === '90') {
      await clearLogs(90);
    }
    setShowClearModal(false);
    setClearConfirmText('');
  };

  const handleExecuteRevert = async () => {
    if (!revertingLog) return;
    setIsReverting(true);
    setRevertFeedback(null);
    try {
      const result = await revertAction(revertingLog.id);
      if (result.success) {
        setRevertFeedback({ type: 'success', message: result.message });
        setTimeout(() => {
          setRevertingLog(null);
          setRevertFeedback(null);
          if (inspectLog && inspectLog.id === revertingLog.id) {
            setInspectLog(null);
          }
        }, 1500);
      } else {
        setRevertFeedback({ type: 'error', message: result.message });
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'حدث خطأ أثناء تنفيذ عملية التراجع';
      setRevertFeedback({ type: 'error', message });
    } finally {
      setIsReverting(false);
    }
  };

  const openRevertPrompt = (log: AuditLogEntry) => {
    setRevertFeedback(null);
    setRevertingLog(log);
  };

  return {
    isLoading,
    isAdmin: currentUser?.role === 'admin',
    viewMode,
    setViewMode,
    searchQuery,
    setSearchQuery,
    selectedAction,
    setSelectedAction,
    selectedUser,
    setSelectedUser,
    selectedEntity,
    setSelectedEntity,
    dateFilter,
    setDateFilter,
    customStartDate,
    setCustomStartDate,
    customEndDate,
    setCustomEndDate,
    currentPage,
    setCurrentPage,
    rowsPerPage,
    setRowsPerPage,
    entityOptions,
    userOptions,
    filteredLogs,
    paginatedLogs,
    totalPages,
    stats,
    hasActiveFilters,
    resetFilters,
    inspectLog,
    setInspectLog,
    showClearModal,
    setShowClearModal,
    clearOption,
    setClearOption,
    clearConfirmText,
    setClearConfirmText,
    revertingLog,
    setRevertingLog,
    isReverting,
    revertFeedback,
    openRevertPrompt,
    handleExportExcel,
    handleConfirmClear,
    handleExecuteRevert,
  };
}
