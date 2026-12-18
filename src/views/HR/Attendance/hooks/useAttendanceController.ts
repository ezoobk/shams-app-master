import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import { useHR, isLogMatchingEmployee } from '../../../../context/HRContext';
import { useAuth } from '../../../../context/AuthContext';
import { useToast } from '../../../../context/ToastContext';
import { useNavigation } from '../../../../context/NavigationContext';
import { useResponsiveViewMode } from '../../../../hooks/useResponsiveViewMode';
import type { HRDayAttendanceAnalysis } from '../../../../types';
import {
  buildAttendanceExportRows,
  computeAttendanceStats,
  extractDepartments,
  filterAttendanceRows,
  getLocalTodayISO,
  shiftISODate,
} from '../utils/attendanceHelpers';
import { buildViewingSlots } from '../utils/attendanceSlotHelpers';
import { useAttendanceActions } from './useAttendanceActions';
import { localDateISO } from '../../../../utils/localDate';

/** Encapsulates daily attendance fetch, filters, view mode, navigation shortcuts, and exports. */
export function useAttendanceController() {
  const {
    employees,
    shifts,
    getEmployeeShifts,
    attendanceLogs,
    setAttendanceLogs,
    fetchDayAttendanceBatch,
    hrRevision,
    isSyncing,
    triggerSync,
    syncStats,
  } = useHR();
  const { hasPermission } = useAuth();
  const toast = useToast();
  const { navParams, navSeq } = useNavigation();

  const [viewMode, setViewMode] = useResponsiveViewMode('hr_attendance_viewMode', 'table');
  const [selectedDate, setSelectedDate] = useState<string>(() => getLocalTodayISO());
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDept, setSelectedDept] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<string>(
    () => navParams.hrAttendanceStatusFilter ?? 'all',
  );
  const prevNavSeqRef = useRef(navSeq);

  useEffect(() => {
    if (prevNavSeqRef.current === navSeq) return;
    prevNavSeqRef.current = navSeq;
    setStatusFilter(navParams.hrAttendanceStatusFilter ?? 'all');
  }, [navSeq, navParams.hrAttendanceStatusFilter]);

  const [selectedZkFilter, setSelectedZkFilter] = useState<string>('all');
  const [viewingEmpId, setViewingEmpId] = useState<string | null>(null);

  const handlePrevDay = () => setSelectedDate(prev => shiftISODate(prev, -1));
  const handleNextDay = () => setSelectedDate(prev => shiftISODate(prev, 1));
  const handleSetToday = () => setSelectedDate(localDateISO());

  const departments = useMemo(() => extractDepartments(employees), [employees]);

  const [dailyAnalysis, setDailyAnalysis] = useState<HRDayAttendanceAnalysis[]>([]);
  const [isLoadingAttendance, setIsLoadingAttendance] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setIsLoadingAttendance(true);
    fetchDayAttendanceBatch(selectedDate, controller.signal)
      .then(res => {
        if (!controller.signal.aborted && Array.isArray(res)) {
          setDailyAnalysis(res);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoadingAttendance(false);
        }
      });
    return () => controller.abort();
  }, [selectedDate, hrRevision, fetchDayAttendanceBatch]);

  const filteredRows = useMemo(
    () =>
      filterAttendanceRows(dailyAnalysis, {
        searchQuery,
        selectedDept,
        statusFilter,
        selectedZkFilter,
      }),
    [dailyAnalysis, searchQuery, selectedDept, statusFilter, selectedZkFilter],
  );

  const stats = useMemo(() => computeAttendanceStats(dailyAnalysis), [dailyAnalysis]);

  const manualEmployeesOnSelectedDateSet = useMemo(() => {
    const set = new Set<string>();
    for (let i = 0; i < attendanceLogs.length; i++) {
      const l = attendanceLogs[i];
      if (!l.checkTime || !l.checkTime.startsWith(selectedDate)) continue;
      if (l.source === 'manual' || l.checkType === 'ABSENT' || (l.notes && l.notes.includes('يدو'))) {
        set.add(String(l.userId));
      }
    }
    return set;
  }, [attendanceLogs, selectedDate]);

  const exportToExcel = () => {
    const exportData = buildAttendanceExportRows(filteredRows);
    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, `حضور_${selectedDate}`);
    XLSX.writeFile(wb, `كشف_حضور_${selectedDate}.xlsx`);
  };

  const viewingEmp = useMemo(
    () => (viewingEmpId ? employees.find(e => e.id === viewingEmpId) || null : null),
    [viewingEmpId, employees],
  );

  const viewingRow = useMemo(
    () => (viewingEmp ? dailyAnalysis.find(r => String(r.employee.id) === String(viewingEmp.id)) || null : null),
    [viewingEmp, dailyAnalysis],
  );

  const viewingEmpLogs = useMemo(() => {
    if (!viewingEmp) return [];
    return attendanceLogs
      .filter(l => isLogMatchingEmployee(l, viewingEmp) && l.checkTime.startsWith(selectedDate))
      .sort((a, b) => a.checkTime.localeCompare(b.checkTime));
  }, [viewingEmp, attendanceLogs, selectedDate]);

  const currentNavEmployees = useMemo(() => {
    if (filteredRows.length > 0) return filteredRows.map(r => r.employee);
    return dailyAnalysis.map(r => r.employee);
  }, [filteredRows, dailyAnalysis]);

  const currentEmpNavIndex = useMemo(() => {
    if (!viewingEmpId) return -1;
    return currentNavEmployees.findIndex(e => e.id === viewingEmpId);
  }, [viewingEmpId, currentNavEmployees]);

  const viewingSlots = useMemo(
    () =>
      viewingEmp && viewingRow
        ? buildViewingSlots({
            viewingEmp,
            viewingRow,
            viewingEmpLogs,
            empShifts: getEmployeeShifts(viewingEmp),
            fallbackShift: shifts[0],
          })
        : [],
    [viewingEmp, viewingRow, viewingEmpLogs, shifts, getEmployeeShifts],
  );

  const actions = useAttendanceActions({
    employees,
    shifts,
    getEmployeeShifts,
    attendanceLogs,
    setAttendanceLogs,
    selectedDate,
    viewingEmp,
    viewingSlots,
    toast,
  });

  const { setInlineAddOpen } = actions;

  const handlePrevEmployee = useCallback(() => {
    if (currentNavEmployees.length <= 1) return;
    const nextIdx = currentEmpNavIndex <= 0 ? currentNavEmployees.length - 1 : currentEmpNavIndex - 1;
    setViewingEmpId(currentNavEmployees[nextIdx].id);
    setInlineAddOpen(false);
  }, [currentNavEmployees, currentEmpNavIndex, setInlineAddOpen]);

  const handleNextEmployee = useCallback(() => {
    if (currentNavEmployees.length <= 1) return;
    const nextIdx = currentEmpNavIndex >= currentNavEmployees.length - 1 ? 0 : currentEmpNavIndex + 1;
    setViewingEmpId(currentNavEmployees[nextIdx].id);
    setInlineAddOpen(false);
  }, [currentNavEmployees, currentEmpNavIndex, setInlineAddOpen]);

  useEffect(() => {
    if (!viewingEmpId) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      const activeTag = (document.activeElement?.tagName || '').toLowerCase();
      if (activeTag === 'input' || activeTag === 'textarea' || activeTag === 'select') return;

      if (e.key === 'ArrowRight') {
        e.preventDefault();
        handlePrevEmployee();
      } else if (e.key === 'ArrowLeft') {
        e.preventDefault();
        handleNextEmployee();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        setViewingEmpId(null);
        setInlineAddOpen(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [viewingEmpId, handlePrevEmployee, handleNextEmployee, setInlineAddOpen]);

  return {
    employees,
    attendanceLogs,
    isSyncing,
    triggerSync,
    syncStats,
    hasPermission,
    viewMode,
    setViewMode,
    selectedDate,
    setSelectedDate,
    handlePrevDay,
    handleNextDay,
    handleSetToday,
    searchQuery,
    setSearchQuery,
    selectedDept,
    setSelectedDept,
    statusFilter,
    setStatusFilter,
    selectedZkFilter,
    setSelectedZkFilter,
    departments,
    dailyAnalysis,
    filteredRows,
    stats,
    isLoadingAttendance,
    manualEmployeesOnSelectedDateSet,
    exportToExcel,
    viewingEmpId,
    setViewingEmpId,
    viewingEmp,
    viewingRow,
    viewingEmpLogs,
    currentNavEmployees,
    currentEmpNavIndex,
    handlePrevEmployee,
    handleNextEmployee,
    viewingSlots,
    ...actions,
  };
}
