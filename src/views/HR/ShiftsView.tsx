import React, { useState } from 'react';
import { useHR } from '../../context/HRContext';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';
import { Clock, Plus } from 'lucide-react';
import type { HRShift } from '../../types';
import { PageHeader } from '../../components/ui/PageHeader';
import { Button } from '../../components/ui/Button';
import { EmptyState } from '../../components/ui/EmptyState';
import { ShiftCard } from './Shifts/components/ShiftCard';
import { ShiftFormModal } from './Shifts/components/ShiftFormModal';
import { ShiftAssignModal } from './Shifts/components/ShiftAssignModal';

export const ShiftsView: React.FC = () => {
  const {
    shifts,
    employees,
    saveShift,
    deleteShift,
    setEmployees
  } = useHR();
  const { hasPermission } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();

  const [editingShift, setEditingShift] = useState<HRShift | null>(null);
  const [isNewShift, setIsNewShift] = useState(false);

  // Assignment Modal
  const [assigningShift, setAssigningShift] = useState<HRShift | null>(null);
  const [selectedEmpIds, setSelectedEmpIds] = useState<string[]>([]);

  // Count employees per shift
  const getEmployeeCountForShift = (shiftId: string, isDefault?: boolean) => {
    return employees.filter(e => {
      const ids = Array.isArray(e.shiftIds) && e.shiftIds.length > 0 ? e.shiftIds : (e.shiftId ? [e.shiftId] : []);
      if (ids.includes(shiftId)) return true;
      if (ids.length === 0 && isDefault) return true;
      return false;
    }).length;
  };

  // Open modal for new shift
  const handleCreateNew = () => {
    const newId = `SHIFT_${Date.now()}`;
    setEditingShift({
      id: newId,
      name: '',
      startTime: '08:00',
      endTime: '17:00',
      lateGraceMinutes: 10,
      earlyGraceMinutes: 10,
      isSplitShift: false,
      splitBreakStart: '13:00',
      splitBreakEnd: '14:00',
      workHours: 8,
      color: '#2563eb',
      isDefault: false,
      notes: ''
    });
    setIsNewShift(true);
  };

  // Open modal for edit shift
  const handleEdit = (shift: HRShift) => {
    setEditingShift({
      ...shift,
      isSplitShift: !!shift.isSplitShift,
      splitBreakStart: shift.splitBreakStart || '13:00',
      splitBreakEnd: shift.splitBreakEnd || '14:00'
    });
    setIsNewShift(false);
  };

  // Save shift
  const handleSaveModal = async () => {
    if (!editingShift) return;
    if (!editingShift.name.trim()) { toast.warning('الرجاء كتابة اسم جدول العمل / الوردية'); return; }

    await saveShift(editingShift);
    setEditingShift(null);
    toast.success('تم حفظ جدول العمل بنجاح');
  };

  // Delete shift
  const handleDelete = async (shift: HRShift) => {
    const count = getEmployeeCountForShift(shift.id, shift.isDefault);
    const ok = await confirm({
      title: 'حذف جدول العمل / الوردية',
      message:
        count > 0
          ? `هناك ${count} موظفاً مرتبطاً بهذا الجدول. عند حذفه، سيتحولون للجدول الافتراضي. هل تريد المتابعة؟`
          : `هل أنت متأكد من حذف الوردية: "${shift.name}"؟`,
      confirmLabel: 'حذف الوردية',
      variant: 'danger',
    });
    if (!ok) return;
    await deleteShift(shift.id);
    toast.success('تم حذف الوردية');
  };

  // Open assign modal
  const handleOpenAssign = (shift: HRShift) => {
    setAssigningShift(shift);
    // Pre-select employees who have this shift in their assigned shifts
    const currentInShift = employees
      .filter(e => {
        const ids = Array.isArray(e.shiftIds) && e.shiftIds.length > 0 ? e.shiftIds : (e.shiftId ? [e.shiftId] : []);
        return ids.includes(shift.id) || (ids.length === 0 && shift.isDefault);
      })
      .map(e => e.id);
    setSelectedEmpIds(currentInShift);
  };

  // Save bulk employee assignment (supports multi-shift)
  const handleSaveAssignment = async () => {
    if (!assigningShift) return;

    const updatedEmployees = employees.map(emp => {
      const isSelected = selectedEmpIds.includes(emp.id);
      const currentIds = Array.isArray(emp.shiftIds) && emp.shiftIds.length > 0
        ? [...emp.shiftIds]
        : (emp.shiftId ? [emp.shiftId] : []);

      let nextIds: string[];
      if (isSelected) {
        if (!currentIds.includes(assigningShift.id)) {
          nextIds = [...currentIds, assigningShift.id];
        } else {
          nextIds = currentIds;
        }
      } else {
        nextIds = currentIds.filter(id => id !== assigningShift.id);
      }

      return {
        ...emp,
        shiftIds: nextIds,
        shiftId: nextIds[0] || ''
      };
    });

    await setEmployees(updatedEmployees);
    setAssigningShift(null);
    toast.success(`تم تحديث جدول العمل لـ (${selectedEmpIds.length}) موظف بنجاح.`);
  };

  const toggleSelectAll = () => {
    if (selectedEmpIds.length === employees.length) {
      setSelectedEmpIds([]);
    } else {
      setSelectedEmpIds(employees.map(e => e.id));
    }
  };

  const canEdit = hasPermission('hr', 'edit');
  const canDelete = hasPermission('hr', 'delete');

  return (
    <div className="space-y-4">
      <PageHeader
        title="جداول العمل والورديات"
        subtitle="تعريف مواعيد الدوام الرسمي، فترات السماح بالتأخير، وتعيين الجدول المناسب لكل موظف"
        icon={Clock}
        actions={
          hasPermission('hr', 'create') ? (
            <Button icon={Plus} onClick={handleCreateNew}>
              إنشاء جدول عمل جديد
            </Button>
          ) : undefined
        }
      />

      {shifts.length === 0 ? (
        <EmptyState
          icon={Clock}
          title="لا توجد جداول عمل"
          description="أنشئ جدول عمل لتحديد مواعيد الدوام وفترات السماح."
        />
      ) : (
        <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
          {shifts.map(shift => (
            <ShiftCard
              key={shift.id}
              shift={shift}
              employeeCount={getEmployeeCountForShift(shift.id, shift.isDefault)}
              canEdit={canEdit}
              canDelete={canDelete}
              onAssign={handleOpenAssign}
              onEdit={handleEdit}
              onDelete={handleDelete}
            />
          ))}
        </div>
      )}

      <ShiftFormModal
        shift={editingShift}
        isNew={isNewShift}
        onChange={setEditingShift}
        onClose={() => setEditingShift(null)}
        onSave={handleSaveModal}
      />

      <ShiftAssignModal
        shift={assigningShift}
        employees={employees}
        selectedIds={selectedEmpIds}
        onChangeSelected={setSelectedEmpIds}
        onToggleAll={toggleSelectAll}
        onClose={() => setAssigningShift(null)}
        onSave={handleSaveAssignment}
      />
    </div>
  );
};
