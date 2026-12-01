import { useEffect, useMemo, useState } from 'react';
import { useHR } from '../../../../context/HRContext';
import { useAuth } from '../../../../context/AuthContext';
import { useToast } from '../../../../context/ToastContext';
import { useConfirm } from '../../../../context/ConfirmContext';
import { useResponsiveViewMode } from '../../../../hooks/useResponsiveViewMode';
import type { HREmployee } from '../../../../types';
import type { ZkLinkFilter } from '../types';
import {
  computeEmployeesStats,
  extractEmployeeDepartments,
  filterEmployees,
  validateEmployeeForm,
} from '../utils/employeesHelpers';

/** Encapsulates all state, filters, bulk operations, ZKTeco sync, and modal CRUD for EmployeesView. */
export function useEmployeesController() {
  const {
    employees,
    shifts,
    getEmployeeShifts,
    saveEmployee,
    deleteEmployee,
    deleteEmployeesBulk,
    setEmployees,
    triggerSync,
    isSyncing,
    hrSettings,
  } = useHR();
  const { hasPermission } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();

  const [viewMode, setViewMode] = useResponsiveViewMode('hr_employees_viewMode', 'table');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDept, setSelectedDept] = useState('all');
  const [selectedSalaryType, setSelectedSalaryType] = useState('all');
  const [selectedZkLink, setSelectedZkLink] = useState<ZkLinkFilter>('all');
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  const [showBulkShiftModal, setShowBulkShiftModal] = useState(false);
  const [bulkSelectedShiftIds, setBulkSelectedShiftIds] = useState<string[]>([]);

  const [editingEmp, setEditingEmp] = useState<HREmployee | null>(null);
  const [isNewEmp, setIsNewEmp] = useState(false);

  // Close open modals cleanly on Escape key
  useEffect(() => {
    if (!editingEmp && !showBulkShiftModal) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (editingEmp) setEditingEmp(null);
        else if (showBulkShiftModal) setShowBulkShiftModal(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [editingEmp, showBulkShiftModal]);

  const departments = useMemo(() => extractEmployeeDepartments(employees), [employees]);

  const filteredEmployees = useMemo(
    () =>
      filterEmployees(employees, {
        searchQuery,
        selectedDept,
        selectedSalaryType,
        selectedZkLink,
      }),
    [employees, searchQuery, selectedDept, selectedSalaryType, selectedZkLink],
  );

  const stats = useMemo(() => computeEmployeesStats(employees), [employees]);

  const handleCreateNew = () => {
    const newId = `EMP_${Date.now()}`;
    const defaultShiftId = hrSettings.defaultShiftId || shifts[0]?.id || '';
    setEditingEmp({
      id: newId,
      badgeNumber: '',
      name: '',
      phone: '',
      ssn: '',
      deptName: departments[0] || 'الإدارة',
      jobTitle: 'موظف',
      shiftId: defaultShiftId,
      shiftIds: defaultShiftId ? [defaultShiftId] : [],
      isZkLinked: false,
      attendanceMode: 'auto_present',
      salaryType: 'monthly',
      basicSalary: 0,
      dailyRate: 0,
      overtimeMode: 'general',
      overtimePercent: 125,
      overtimeFixedAmount: 15,
      isActive: true,
    });
    setIsNewEmp(true);
  };

  const handleEdit = (emp: HREmployee) => {
    const currentShiftIds =
      Array.isArray(emp.shiftIds) && emp.shiftIds.length > 0
        ? emp.shiftIds
        : (emp.shiftId ? [emp.shiftId] : []);
    const isZk = emp.isZkLinked !== false;
    const defaultAttMode = isZk ? 'biometric' : (emp.salaryType === 'daily' ? 'manual' : 'auto_present');
    setEditingEmp({
      ...emp,
      badgeNumber: emp.badgeNumber || '',
      isZkLinked: isZk,
      attendanceMode: emp.attendanceMode || defaultAttMode,
      shiftIds: currentShiftIds,
      shiftId: currentShiftIds[0] || emp.shiftId || '',
    });
    setIsNewEmp(false);
  };

  const handleSaveModal = async () => {
    if (!editingEmp) return;
    const validation = validateEmployeeForm(editingEmp, employees);
    if (!validation.valid) {
      toast.warning(validation.error);
      return;
    }

    const currentShiftIds =
      Array.isArray(editingEmp.shiftIds) && editingEmp.shiftIds.length > 0
        ? editingEmp.shiftIds
        : (editingEmp.shiftId ? [editingEmp.shiftId] : []);
    const defaultAttMode = validation.isZk
      ? 'biometric'
      : (editingEmp.salaryType === 'daily' ? 'manual' : 'auto_present');

    await saveEmployee({
      ...editingEmp,
      badgeNumber: validation.trimmedBadge,
      isZkLinked: validation.isZk,
      attendanceMode: editingEmp.attendanceMode || defaultAttMode,
      shiftIds: currentShiftIds,
      shiftId: currentShiftIds[0] || '',
    });
    setEditingEmp(null);
  };

  const handleBulkAssignShifts = async () => {
    if (selectedIds.length === 0) return;
    if (bulkSelectedShiftIds.length === 0) {
      toast.warning('الرجاء اختيار وردية واحدة على الأقل');
      return;
    }

    const updated = employees.map(emp =>
      selectedIds.includes(emp.id)
        ? { ...emp, shiftIds: bulkSelectedShiftIds, shiftId: bulkSelectedShiftIds[0] || '' }
        : emp,
    );

    await setEmployees(updated);
    setShowBulkShiftModal(false);
    setSelectedIds([]);
    toast.success(`تم تعيين جداول العمل لـ (${selectedIds.length}) موظف بنجاح.`);
  };

  const handleDelete = async (emp: HREmployee) => {
    const ok = await confirm({
      title: 'حذف موظف',
      message: `هل أنت متأكد من حذف الموظف: "${emp.name}"؟`,
      confirmLabel: 'حذف الموظف',
      variant: 'danger',
    });
    if (!ok) return;
    await deleteEmployee(emp.id);
    setSelectedIds(prev => prev.filter(id => id !== emp.id));
    toast.success('تم حذف الموظف');
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    const ok = await confirm({
      title: 'حذف مجموعة موظفين',
      message: `هل أنت متأكد من حذف (${selectedIds.length}) موظف دفعة واحدة من المنظومة؟`,
      confirmLabel: 'حذف المحددين',
      variant: 'danger',
    });
    if (!ok) return;
    await deleteEmployeesBulk(selectedIds);
    setSelectedIds([]);
    toast.success('تم حذف الموظفين المحددين');
  };

  const handleMatchActive = async () => {
    const ip = hrSettings.zkDeviceIp || '192.168.16.200';
    const ok = await confirm({
      title: 'مطابقة الموظفين مع جهاز البصمة',
      message:
        `هل تريد مطابقة الموظفين مع جهاز البصمة (${ip})؟\n\n` +
        'سيتم استيراد واعتماد الموظفين النشطين في الجهاز فقط، وحذف الموظفين القدامى غير المسجلين في الجهاز من المنظومة نهائياً.',
      confirmLabel: 'بدء المطابقة',
      variant: 'danger',
    });
    if (!ok) return;

    const res = await triggerSync({ matchActiveOnly: true, purgeMissing: true });
    if (res.success) {
      toast.success(
        `تمت المطابقة بنجاح!\n` +
          `• الموظفون النشطون في الجهاز: ${res.activeUsersCount || res.totalUsers}\n` +
          `• الموظفون القدامى الذين تم حذفهم: ${res.purgedUsersCount || 0}`,
        6000,
      );
    } else {
      toast.error(`تعذرت المطابقة مع الجهاز: ${res.error}`);
    }
  };

  const handleToggleSelectAll = () => {
    if (selectedIds.length === filteredEmployees.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(filteredEmployees.map(e => e.id));
    }
  };

  const handleToggleSelectOne = (id: string) => {
    setSelectedIds(prev => (prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]));
  };

  return {
    employees,
    shifts,
    getEmployeeShifts,
    hasPermission,
    isSyncing,
    triggerSync,
    viewMode,
    setViewMode,
    searchQuery,
    setSearchQuery,
    selectedDept,
    setSelectedDept,
    selectedSalaryType,
    setSelectedSalaryType,
    selectedZkLink,
    setSelectedZkLink,
    departments,
    filteredEmployees,
    stats,
    selectedIds,
    setSelectedIds,
    handleToggleSelectAll,
    handleToggleSelectOne,
    showBulkShiftModal,
    setShowBulkShiftModal,
    bulkSelectedShiftIds,
    setBulkSelectedShiftIds,
    handleBulkAssignShifts,
    editingEmp,
    setEditingEmp,
    isNewEmp,
    handleCreateNew,
    handleEdit,
    handleSaveModal,
    handleDelete,
    handleBulkDelete,
    handleMatchActive,
  };
}
