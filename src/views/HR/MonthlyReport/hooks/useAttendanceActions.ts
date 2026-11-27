import { useState } from 'react';
import { isLogMatchingEmployee } from '../../../../context/HRContext';
import { useToast } from '../../../../context/ToastContext';
import { useConfirm } from '../../../../context/ConfirmContext';
import { resolveSlotScheduledTime } from '../utils/slotCalculator';
import { generateMissingDayLogs, generateMissingMonthLogs } from '../utils/bulkAutofill';
import type {
  HREmployee,
  HRAttendanceLog,
  HRShift,
  HRMonthAttendanceAnalysis,
} from '../../../../types';
import type { ViewingSlot, SlotKey } from '../types';

const DEFAULT_FALLBACK_SHIFT: HRShift = {
  id: 'default',
  name: 'الوردية الافتراضية',
  startTime: '08:00',
  endTime: '16:00',
  workHours: 8,
  isSplitShift: false,
  lateGraceMinutes: 0,
  earlyGraceMinutes: 0,
};

export interface UseAttendanceActionsProps {
  selectedEmployee: HREmployee | undefined;
  shifts: HRShift[];
  attendanceLogs: HRAttendanceLog[];
  setAttendanceLogs: (logs: HRAttendanceLog[]) => Promise<unknown>;
  getEmployeeShift: (employee: HREmployee) => HRShift;
  getEmployeeShifts: (employee: HREmployee) => HRShift[];
  employeeTimecardData: HRMonthAttendanceAnalysis | null;
  hasCreatePermission: boolean;
}

export function useAttendanceActions({
  selectedEmployee,
  shifts,
  attendanceLogs,
  setAttendanceLogs,
  getEmployeeShift,
  getEmployeeShifts,
  employeeTimecardData,
  hasCreatePermission,
}: UseAttendanceActionsProps) {
  const toast = useToast();
  const confirm = useConfirm();
  const [punchingCell, setPunchingCell] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const getSlotScheduledTime = (
    slotKey: SlotKey,
    dayShift?: HRShift,
    dayShifts?: HRShift[]
  ): string => {
    const defaultShift = selectedEmployee ? getEmployeeShift(selectedEmployee) : shifts[0];
    const empShifts = dayShifts && dayShifts.length > 0 ? dayShifts : selectedEmployee ? getEmployeeShifts(selectedEmployee) : [];
    return resolveSlotScheduledTime(slotKey, selectedEmployee, dayShift, empShifts, defaultShift);
  };

  const handleQuickFillSlot = async (
    slot: ViewingSlot,
    timeStr: string,
    targetDate: string
  ) => {
    if (!selectedEmployee || !targetDate) return;

    const punchTime = timeStr || slot.scheduledTime;
    const fullTimeStr = `${targetDate} ${punchTime}:00`;
    const newLogId = `MANUAL_${selectedEmployee.id}_${slot.id}_${Date.now()}`;

    const newLog: HRAttendanceLog = {
      id: newLogId,
      userId: selectedEmployee.id,
      badgeNumber: selectedEmployee.badgeNumber || selectedEmployee.id,
      checkTime: fullTimeStr,
      checkType: slot.type,
      source: 'manual',
      notes: `تعديل/تعبئة يدوية: ${slot.label}`,
    };

    const cleanLogs = attendanceLogs.filter((l) => {
      const isUserMatch = isLogMatchingEmployee(l, selectedEmployee);
      if (isUserMatch && l.checkTime.startsWith(targetDate) && l.checkType === 'ABSENT') {
        return false;
      }
      return slot.matchedLog ? l.id !== slot.matchedLog.id : true;
    });

    await setAttendanceLogs([newLog, ...cleanLogs]);
  };

  const handleEditExistingPunch = async (logId: string, newTime: string, dateStr: string) => {
    if (!selectedEmployee) return;
    if (!newTime) { toast.warning('الرجاء إدخال وقت البصمة الجديد'); return; }
    const fullTimeStr = `${dateStr} ${newTime}:00`;

    const updated = attendanceLogs.map((l) => {
      if (l.id === logId) {
        return {
          ...l,
          checkTime: fullTimeStr,
          source: 'manual' as const,
          notes: (l.notes ? l.notes + ' - ' : '') + 'تم تعديل الوقت يدوياً',
        };
      }
      return l;
    });

    const cleanLogs = updated.filter((l) => {
      const isUserMatch = isLogMatchingEmployee(l, selectedEmployee);
      return !(isUserMatch && l.checkTime.startsWith(dateStr) && l.checkType === 'ABSENT');
    });

    await setAttendanceLogs(cleanLogs);
  };

  const handleDeleteOrUndoPunch = async (logId: string) => {
    const updated = attendanceLogs.filter((l) => l.id !== logId);
    await setAttendanceLogs(updated);
  };

  const handleDirectCellPunch = async (
    dateStr: string,
    slotKey: SlotKey,
    dayShift?: HRShift,
    dayShifts?: HRShift[]
  ) => {
    if (!selectedEmployee) return;
    if (!hasCreatePermission) {
      toast.error('ليس لديك صلاحية لتعديل سجلات الحضور');
      return;
    }

    const cellKey = `${dateStr}_${slotKey}`;
    setPunchingCell(cellKey);

    try {
      const punchTime = getSlotScheduledTime(slotKey, dayShift, dayShifts);
      const isCheckIn = slotKey.endsWith('_in');
      const slotLabels = {
        p1_in: 'دخول ص (1)',
        p1_out: 'خروج ص (1)',
        p2_in: 'دخول م (2)',
        p2_out: 'خروج م (2)',
      };

      const newLogId = `MANUAL_${selectedEmployee.id}_${slotKey}_${Date.now()}`;
      const newLog: HRAttendanceLog = {
        id: newLogId,
        userId: selectedEmployee.id,
        badgeNumber: selectedEmployee.badgeNumber || selectedEmployee.id,
        checkTime: `${dateStr} ${punchTime}:00`,
        checkType: isCheckIn ? 'I' : 'O',
        source: 'manual',
        notes: `تعبئة مباشرة: ${slotLabels[slotKey]}`,
      };

      const cleanLogs = attendanceLogs.filter((l) => {
        const isUserMatch = isLogMatchingEmployee(l, selectedEmployee);
        return !(isUserMatch && l.checkTime.startsWith(dateStr) && l.checkType === 'ABSENT');
      });

      await setAttendanceLogs([newLog, ...cleanLogs]);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('Error adding direct punch:', err);
      toast.error('حدث خطأ أثناء إضافة البصمة المباشرة: ' + msg);
    } finally {
      setPunchingCell(null);
    }
  };

  const handleFillAllMissingForDay = async (targetDate: string) => {
    if (!selectedEmployee) return;
    if (!hasCreatePermission) {
      toast.error('ليس لديك صلاحية لتعديل سجلات الحضور');
      return;
    }

    const empShifts = getEmployeeShifts(selectedEmployee);
    const dayShift = getEmployeeShift(selectedEmployee);

    const dayLogs = attendanceLogs.filter((l) => {
      const isUserMatch = isLogMatchingEmployee(l, selectedEmployee);
      return isUserMatch && l.checkTime.startsWith(targetDate) && l.checkType !== 'ABSENT';
    });

    const newPunchLogs = generateMissingDayLogs(
      selectedEmployee,
      targetDate,
      empShifts,
      dayShift,
      dayLogs
    );

    if (newPunchLogs.length === 0) return;

    const cleanLogs = attendanceLogs.filter((l) => {
      const isUserMatch = isLogMatchingEmployee(l, selectedEmployee);
      return !(isUserMatch && l.checkTime.startsWith(targetDate) && l.checkType === 'ABSENT');
    });

    await setAttendanceLogs([...newPunchLogs, ...cleanLogs]);
  };

  const handleQuickToggleAttendanceForDay = async (targetDate: string, currentStatus: string) => {
    if (!selectedEmployee) return;
    try {
      const empShifts = getEmployeeShifts(selectedEmployee);
      const targetShifts =
        empShifts.length > 0
          ? empShifts
          : [shifts[0] || DEFAULT_FALLBACK_SHIFT];

      if (currentStatus === 'absent') {
        const newPunchLogs: HRAttendanceLog[] = [];
        targetShifts.forEach((s, idx) => {
          const inTime = `${targetDate} ${s.startTime || '08:00'}:00`;
          const outTime = `${targetDate} ${s.endTime || '16:00'}:00`;
          newPunchLogs.push({
            id: `MANUAL_IN_${selectedEmployee.id}_${Date.now()}_${idx}`,
            userId: selectedEmployee.id,
            badgeNumber: selectedEmployee.badgeNumber || selectedEmployee.id,
            checkTime: inTime,
            checkType: 'I',
            source: 'manual',
            notes: `تحضير يدوي معتمد (${s.name || 'الوردية'})`,
          });
          newPunchLogs.push({
            id: `MANUAL_OUT_${selectedEmployee.id}_${Date.now() + 1}_${idx}`,
            userId: selectedEmployee.id,
            badgeNumber: selectedEmployee.badgeNumber || selectedEmployee.id,
            checkTime: outTime,
            checkType: 'O',
            source: 'manual',
            notes: `تحضير يدوي معتمد (${s.name || 'الوردية'})`,
          });
        });

        const cleanLogs = attendanceLogs.filter((l) => {
          const isUserMatch = isLogMatchingEmployee(l, selectedEmployee);
          return !(
            isUserMatch &&
            l.checkTime.startsWith(targetDate) &&
            (l.checkType === 'ABSENT' || l.source === 'manual' || (l.notes && l.notes.includes('يدو')))
          );
        });

        await setAttendanceLogs([...newPunchLogs, ...cleanLogs]);
      } else {
        const absentLog: HRAttendanceLog = {
          id: `MANUAL_ABSENT_${selectedEmployee.id}_${Date.now()}`,
          userId: selectedEmployee.id,
          badgeNumber: selectedEmployee.badgeNumber || selectedEmployee.id,
          checkTime: `${targetDate} 12:00:00`,
          checkType: 'ABSENT',
          source: 'manual',
          notes: 'غياب يدوي معتمد',
        };

        const cleanLogs = attendanceLogs.filter((l) => {
          const isUserMatch = isLogMatchingEmployee(l, selectedEmployee);
          return !(
            isUserMatch &&
            l.checkTime.startsWith(targetDate) &&
            (l.checkType === 'ABSENT' || l.source === 'manual' || (l.notes && l.notes.includes('يدو')))
          );
        });

        await setAttendanceLogs([absentLog, ...cleanLogs]);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('Error in handleQuickToggleAttendanceForDay:', err);
      toast.error('حدث خطأ أثناء تعديل حالة الحضور: ' + msg);
    }
  };

  const handleResetManualDay = async (targetDate: string) => {
    if (!selectedEmployee) return;
    try {
      const cleanLogs = attendanceLogs.filter((l) => {
        const isUserMatch = isLogMatchingEmployee(l, selectedEmployee);
        return !(
          isUserMatch &&
          l.checkTime.startsWith(targetDate) &&
          (l.checkType === 'ABSENT' || l.source === 'manual' || (l.notes && l.notes.includes('يدو')))
        );
      });
      await setAttendanceLogs(cleanLogs);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      console.error('Error in handleResetManualDay:', err);
      toast.error('حدث خطأ أثناء إعادة الضبط: ' + msg);
    }
  };

  const handleCustomAddPunch = async (
    editingDayDate: string,
    inlineAddTime: string,
    inlineAddType: 'I' | 'O',
    inlineAddNotes: string
  ) => {
    if (!selectedEmployee || !editingDayDate) return;
    if (!inlineAddTime) { toast.warning('الرجاء إدخال وقت البصمة'); return; }

    const fullTimeStr = `${editingDayDate} ${inlineAddTime}:00`;
    const newLogId = `MANUAL_CUSTOM_${Date.now()}`;

    const newLog: HRAttendanceLog = {
      id: newLogId,
      userId: selectedEmployee.id,
      badgeNumber: selectedEmployee.badgeNumber || selectedEmployee.id,
      checkTime: fullTimeStr,
      checkType: inlineAddType,
      source: 'manual',
      notes: inlineAddNotes || 'إضافة يدوية مخصصة',
    };

    const cleanLogs = attendanceLogs.filter((l) => {
      const isUserMatch = isLogMatchingEmployee(l, selectedEmployee);
      return !(isUserMatch && l.checkTime.startsWith(editingDayDate) && l.checkType === 'ABSENT');
    });

    await setAttendanceLogs([newLog, ...cleanLogs]);
  };

  const handleFillAllMissingInMonth = async () => {
    if (!selectedEmployee || !employeeTimecardData) return;
    const workDaysToFill = employeeTimecardData.dailyDetails.filter(
      (d) => d.status !== 'weekend' && d.status !== 'leave' && (d.status === 'absent' || d.workedHours === 0)
    );

    if (workDaysToFill.length === 0) {
      toast.info('لا توجد أيام عمل ناقصة أو غائبة في هذا الشهر لتعبئتها.');
      return;
    }

    const ok = await confirm({
      title: 'تعبئة أيام العمل الناقصة',
      message: `هل أنت متأكد من تعبئة الحضور لكافة أيام العمل غير المسجلة (${workDaysToFill.length} يوم) لهذا الموظف؟`,
      confirmLabel: 'تعبئة الحضور',
      variant: 'primary',
    });
    if (!ok) {
      return;
    }

    setIsProcessing(true);
    try {
      const empShifts = getEmployeeShifts(selectedEmployee);
      const targetShifts =
        empShifts.length > 0
          ? empShifts
          : [shifts[0] || DEFAULT_FALLBACK_SHIFT];

      const newLogs = generateMissingMonthLogs(selectedEmployee, workDaysToFill, targetShifts);
      const datesSet = new Set(workDaysToFill.map((d) => d.date));

      const cleanLogs = attendanceLogs.filter((l) => {
        const isUserMatch = isLogMatchingEmployee(l, selectedEmployee);
        const logDate = l.checkTime.slice(0, 10);
        return !(isUserMatch && datesSet.has(logDate) && l.checkType === 'ABSENT');
      });

      await setAttendanceLogs([...newLogs, ...cleanLogs]);
      toast.success(`تمت تعبئة ${workDaysToFill.length} يوم عمل بنجاح.`);
    } finally {
      setIsProcessing(false);
    }
  };

  return {
    punchingCell,
    isProcessing,
    getSlotScheduledTime,
    handleDirectCellPunch,
    handleQuickFillSlot,
    handleEditExistingPunch,
    handleDeleteOrUndoPunch,
    handleFillAllMissingForDay,
    handleQuickToggleAttendanceForDay,
    handleResetManualDay,
    handleCustomAddPunch,
    handleFillAllMissingInMonth,
  };
}
