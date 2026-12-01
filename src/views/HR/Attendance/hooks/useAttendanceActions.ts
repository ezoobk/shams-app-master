import { useState } from 'react';
import { isLogMatchingEmployee } from '../../../../context/HRContext';
import type { HRAttendanceLog, HREmployee, HRShift } from '../../../../types';
import type { ViewingSlot } from '../types';

interface UseAttendanceActionsParams {
  employees: HREmployee[];
  shifts: HRShift[];
  getEmployeeShifts: (emp: HREmployee) => HRShift[];
  attendanceLogs: HRAttendanceLog[];
  setAttendanceLogs: (logs: HRAttendanceLog[]) => Promise<unknown>;
  selectedDate: string;
  viewingEmp: HREmployee | null;
  viewingSlots: ViewingSlot[];
  toast: {
    error: (msg: string) => void;
    warning: (msg: string) => void;
    success: (msg: string) => void;
  };
}

/** Handles quick toggles, manual day resets, custom modal punches, and slot-level fill/undo actions. */
export function useAttendanceActions({
  employees,
  shifts,
  getEmployeeShifts,
  attendanceLogs,
  setAttendanceLogs,
  selectedDate,
  viewingEmp,
  viewingSlots,
  toast,
}: UseAttendanceActionsParams) {
  const [slotInputTimes, setSlotInputTimes] = useState<Record<string, string>>({});
  const [inlineAddOpen, setInlineAddOpen] = useState(false);
  const [inlineAddTime, setInlineAddTime] = useState('12:00');
  const [inlineAddType, setInlineAddType] = useState('I');
  const [inlineAddNotes, setInlineAddNotes] = useState('');

  const [showManualPunchModal, setShowManualPunchModal] = useState(false);
  const [manualEmpId, setManualEmpId] = useState('');
  const [manualTime, setManualTime] = useState('08:00');
  const [manualType, setManualType] = useState('I');
  const [manualNotes, setManualNotes] = useState('');

  const handleQuickToggleAttendance = async (emp: HREmployee, currentStatus: string) => {
    try {
      const empShifts = getEmployeeShifts(emp);
      const targetShifts =
        empShifts.length > 0
          ? empShifts
          : [
              shifts[0] || {
                id: 'default',
                name: 'الوردية الافتراضية',
                startTime: '08:00',
                endTime: '16:00',
                lateGraceMinutes: 0,
                earlyGraceMinutes: 0,
                workHours: 8,
              },
            ];

      const cleanLogs = attendanceLogs.filter(l => {
        const isUserMatch = isLogMatchingEmployee(l, emp);
        return !(
          isUserMatch &&
          l.checkTime.startsWith(selectedDate) &&
          (l.checkType === 'ABSENT' || l.source === 'manual' || (l.notes && l.notes.includes('يدو')))
        );
      });

      if (currentStatus === 'absent') {
        const newPunchLogs: HRAttendanceLog[] = [];
        targetShifts.forEach((s, idx) => {
          newPunchLogs.push({
            id: `MANUAL_IN_${emp.id}_${Date.now()}_${idx}`,
            userId: emp.id,
            badgeNumber: emp.badgeNumber || emp.id,
            checkTime: `${selectedDate} ${s.startTime || '08:00'}:00`,
            checkType: 'I',
            source: 'manual',
            notes: `تحضير يدوي معتمد (${s.name || 'الوردية'})`,
          });
          newPunchLogs.push({
            id: `MANUAL_OUT_${emp.id}_${Date.now() + 1}_${idx}`,
            userId: emp.id,
            badgeNumber: emp.badgeNumber || emp.id,
            checkTime: `${selectedDate} ${s.endTime || '16:00'}:00`,
            checkType: 'O',
            source: 'manual',
            notes: `تحضير يدوي معتمد (${s.name || 'الوردية'})`,
          });
        });
        await setAttendanceLogs([...newPunchLogs, ...cleanLogs]);
      } else {
        const absentLog: HRAttendanceLog = {
          id: `MANUAL_ABSENT_${emp.id}_${Date.now()}`,
          userId: emp.id,
          badgeNumber: emp.badgeNumber || emp.id,
          checkTime: `${selectedDate} 12:00:00`,
          checkType: 'ABSENT',
          source: 'manual',
          notes: 'غياب يدوي معتمد',
        };
        await setAttendanceLogs([absentLog, ...cleanLogs]);
      }
    } catch (err: unknown) {
      console.error('Error in handleQuickToggleAttendance:', err);
      toast.error('حدث خطأ أثناء تعديل حالة الحضور: ' + (err instanceof Error ? err.message : String(err)));
    }
  };

  const handleResetManualDay = async (emp: HREmployee) => {
    try {
      const cleanLogs = attendanceLogs.filter(l => {
        const isUserMatch = isLogMatchingEmployee(l, emp);
        return !(
          isUserMatch &&
          l.checkTime.startsWith(selectedDate) &&
          (l.checkType === 'ABSENT' || l.source === 'manual' || (l.notes && l.notes.includes('يدو')))
        );
      });
      await setAttendanceLogs(cleanLogs);
    } catch (err: unknown) {
      console.error('Error in handleResetManualDay:', err);
      toast.error('حدث خطأ أثناء إعادة الضبط: ' + (err instanceof Error ? err.message : String(err)));
    }
  };

  const handleAddManualPunch = async () => {
    if (!manualEmpId) {
      toast.warning('الرجاء اختيار الموظف');
      return;
    }
    if (!manualTime) {
      toast.warning('الرجاء إدخال وقت البصمة');
      return;
    }

    const emp = employees.find(e => e.id === manualEmpId);
    const newLog: HRAttendanceLog = {
      id: `MANUAL_${Date.now()}`,
      userId: manualEmpId,
      badgeNumber: emp?.badgeNumber || manualEmpId,
      checkTime: `${selectedDate} ${manualTime}:00`,
      checkType: manualType,
      source: 'manual',
      notes: manualNotes || 'إضافة يدوية',
    };

    await setAttendanceLogs([newLog, ...attendanceLogs]);
    setShowManualPunchModal(false);
    setManualNotes('');
    toast.success('تمت إضافة البصمة اليدوية بنجاح.');
  };

  const handleQuickFillSlot = async (slot: ViewingSlot, timeStr?: string) => {
    if (!viewingEmp) return;
    const punchTime = timeStr || slotInputTimes[slot.id] || slot.scheduledTime;
    const newLog: HRAttendanceLog = {
      id: `MANUAL_${viewingEmp.id}_${slot.id}_${Date.now()}`,
      userId: viewingEmp.id,
      badgeNumber: viewingEmp.badgeNumber || viewingEmp.id,
      checkTime: `${selectedDate} ${punchTime}:00`,
      checkType: slot.type,
      source: 'manual',
      notes: `تعبئة يدوية: ${slot.label}`,
    };

    const cleanLogs = attendanceLogs.filter(l => {
      const isUserMatch = isLogMatchingEmployee(l, viewingEmp);
      if (isUserMatch && l.checkTime.startsWith(selectedDate) && l.checkType === 'ABSENT') return false;
      return slot.matchedLog ? l.id !== slot.matchedLog.id : true;
    });

    await setAttendanceLogs([newLog, ...cleanLogs]);
  };

  const handleUndoSlotPunch = async (logId: string) => {
    await setAttendanceLogs(attendanceLogs.filter(l => l.id !== logId));
  };

  const handleFillAllMissingSlots = async () => {
    if (!viewingEmp) return;
    const missingSlots = viewingSlots.filter(s => !s.matchedLog && !s.recordedTime);
    if (missingSlots.length === 0) return;

    const newLogs: HRAttendanceLog[] = missingSlots.map((slot, idx) => ({
      id: `MANUAL_${viewingEmp.id}_${slot.id}_${Date.now() + idx}`,
      userId: viewingEmp.id,
      badgeNumber: viewingEmp.badgeNumber || viewingEmp.id,
      checkTime: `${selectedDate} ${slotInputTimes[slot.id] || slot.scheduledTime}:00`,
      checkType: slot.type,
      source: 'manual',
      notes: `تعبئة يدوية سريعة: ${slot.label}`,
    }));

    const cleanLogs = attendanceLogs.filter(l => {
      const isUserMatch = isLogMatchingEmployee(l, viewingEmp);
      return !(isUserMatch && l.checkTime.startsWith(selectedDate) && l.checkType === 'ABSENT');
    });

    await setAttendanceLogs([...newLogs, ...cleanLogs]);
  };

  const handleCustomAddPunch = async () => {
    if (!viewingEmp) return;
    if (!inlineAddTime) {
      toast.warning('الرجاء إدخال وقت البصمة');
      return;
    }

    const newLog: HRAttendanceLog = {
      id: `MANUAL_CUSTOM_${Date.now()}`,
      userId: viewingEmp.id,
      badgeNumber: viewingEmp.badgeNumber || viewingEmp.id,
      checkTime: `${selectedDate} ${inlineAddTime}:00`,
      checkType: inlineAddType,
      source: 'manual',
      notes: inlineAddNotes || 'إضافة يدوية مخصصة',
    };

    const cleanLogs = attendanceLogs.filter(l => {
      const isUserMatch = isLogMatchingEmployee(l, viewingEmp);
      return !(isUserMatch && l.checkTime.startsWith(selectedDate) && l.checkType === 'ABSENT');
    });

    await setAttendanceLogs([newLog, ...cleanLogs]);
    setInlineAddOpen(false);
    setInlineAddNotes('');
  };

  return {
    slotInputTimes,
    setSlotInputTimes,
    inlineAddOpen,
    setInlineAddOpen,
    inlineAddTime,
    setInlineAddTime,
    inlineAddType,
    setInlineAddType,
    inlineAddNotes,
    setInlineAddNotes,
    showManualPunchModal,
    setShowManualPunchModal,
    manualEmpId,
    setManualEmpId,
    manualTime,
    setManualTime,
    manualType,
    setManualType,
    manualNotes,
    setManualNotes,
    handleQuickToggleAttendance,
    handleResetManualDay,
    handleAddManualPunch,
    handleQuickFillSlot,
    handleUndoSlotPunch,
    handleFillAllMissingSlots,
    handleCustomAddPunch,
  };
}
