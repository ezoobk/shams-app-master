import { useState, useMemo } from 'react';
import { isLogMatchingEmployee } from '../../../../context/HRContext';
import { calculateEditingSlots } from '../utils/slotCalculator';
import { useAttendanceActions } from './useAttendanceActions';
import type {
  HREmployee,
  HRAttendanceLog,
  HRShift,
  HRDayAttendanceAnalysis,
  HRMonthAttendanceAnalysis,
} from '../../../../types';
import type { ViewingSlot } from '../types';

export interface UseDayAttendanceEditorProps {
  selectedEmployee: HREmployee | undefined;
  shifts: HRShift[];
  attendanceLogs: HRAttendanceLog[];
  setAttendanceLogs: (logs: HRAttendanceLog[]) => Promise<unknown>;
  analyzeDayAttendance: (date: string, employee: HREmployee) => HRDayAttendanceAnalysis;
  getEmployeeShift: (employee: HREmployee) => HRShift;
  getEmployeeShifts: (employee: HREmployee) => HRShift[];
  employeeTimecardData: HRMonthAttendanceAnalysis | null;
  hasCreatePermission: boolean;
}

export function useDayAttendanceEditor({
  selectedEmployee,
  shifts,
  attendanceLogs,
  setAttendanceLogs,
  analyzeDayAttendance,
  getEmployeeShift,
  getEmployeeShifts,
  employeeTimecardData,
  hasCreatePermission,
}: UseDayAttendanceEditorProps) {
  const [editingDayDate, setEditingDayDate] = useState<string | null>(null);
  const [slotInputTimes, setSlotInputTimes] = useState<{ [slotId: string]: string }>({});
  const [editingSlotId, setEditingSlotId] = useState<string | null>(null);
  const [editTimeValue, setEditTimeValue] = useState<string>('');
  const [editingRawLogId, setEditingRawLogId] = useState<string | null>(null);
  const [editingRawLogTime, setEditingRawLogTime] = useState<string>('');
  const [inlineAddOpen, setInlineAddOpen] = useState(false);
  const [inlineAddTime, setInlineAddTime] = useState('08:00');
  const [inlineAddType, setInlineAddType] = useState<'I' | 'O'>('I');
  const [inlineAddNotes, setInlineAddNotes] = useState('');

  const actions = useAttendanceActions({
    selectedEmployee,
    shifts,
    attendanceLogs,
    setAttendanceLogs,
    getEmployeeShift,
    getEmployeeShifts,
    employeeTimecardData,
    hasCreatePermission,
  });

  const editingDayAnalysis = useMemo(() => {
    if (!selectedEmployee || !editingDayDate) return null;
    return analyzeDayAttendance(editingDayDate, selectedEmployee);
  }, [selectedEmployee, editingDayDate, attendanceLogs, analyzeDayAttendance]);

  const editingDayLogs = useMemo(() => {
    if (!selectedEmployee || !editingDayDate) return [];
    return attendanceLogs
      .filter((l) => {
        const isUserMatch = isLogMatchingEmployee(l, selectedEmployee);
        return isUserMatch && l.checkTime.startsWith(editingDayDate);
      })
      .sort((a, b) => a.checkTime.localeCompare(b.checkTime));
  }, [selectedEmployee, editingDayDate, attendanceLogs]);

  const editingSlots = useMemo((): ViewingSlot[] => {
    if (!selectedEmployee || !editingDayAnalysis || !editingDayDate) return [];
    const empShifts = getEmployeeShifts(selectedEmployee);
    return calculateEditingSlots(
      selectedEmployee,
      editingDayAnalysis,
      editingDayDate,
      editingDayLogs,
      empShifts,
      shifts
    );
  }, [selectedEmployee, editingDayAnalysis, editingDayDate, editingDayLogs, shifts, getEmployeeShifts]);

  const currentDayIndex = useMemo(() => {
    if (!editingDayDate || !employeeTimecardData) return -1;
    return employeeTimecardData.dailyDetails.findIndex((d) => d.date === editingDayDate);
  }, [editingDayDate, employeeTimecardData]);

  const handlePrevDay = () => {
    if (!employeeTimecardData || currentDayIndex <= 0) return;
    setEditingDayDate(employeeTimecardData.dailyDetails[currentDayIndex - 1].date);
    setInlineAddOpen(false);
    setEditingSlotId(null);
    setEditingRawLogId(null);
  };

  const handleNextDay = () => {
    if (!employeeTimecardData || currentDayIndex >= employeeTimecardData.dailyDetails.length - 1) return;
    setEditingDayDate(employeeTimecardData.dailyDetails[currentDayIndex + 1].date);
    setInlineAddOpen(false);
    setEditingSlotId(null);
    setEditingRawLogId(null);
  };

  const handleFillMissingSlotsInModal = async () => {
    if (!selectedEmployee || !editingDayDate) return;
    const missingSlots = editingSlots.filter((s) => !s.matchedLog && !s.recordedTime);
    if (missingSlots.length === 0) return;

    const newLogs: HRAttendanceLog[] = missingSlots.map((slot, idx) => {
      const punchTime = slotInputTimes[slot.id] || slot.scheduledTime;
      return {
        id: `MANUAL_${selectedEmployee.id}_${slot.id}_${Date.now() + idx}`,
        userId: selectedEmployee.id,
        badgeNumber: selectedEmployee.badgeNumber || selectedEmployee.id,
        checkTime: `${editingDayDate} ${punchTime}:00`,
        checkType: slot.type,
        source: 'manual',
        notes: `تعبئة يدوية سريعة: ${slot.label}`,
      };
    });

    const cleanLogs = attendanceLogs.filter((l) => {
      const isUserMatch = isLogMatchingEmployee(l, selectedEmployee);
      return !(isUserMatch && l.checkTime.startsWith(editingDayDate) && l.checkType === 'ABSENT');
    });

    await setAttendanceLogs([...newLogs, ...cleanLogs]);
  };

  const handleCustomAddPunchWrapper = async () => {
    if (!editingDayDate) return;
    await actions.handleCustomAddPunch(editingDayDate, inlineAddTime, inlineAddType, inlineAddNotes);
    setInlineAddOpen(false);
    setInlineAddNotes('');
  };

  return {
    editingDayDate,
    setEditingDayDate,
    slotInputTimes,
    setSlotInputTimes,
    editingSlotId,
    setEditingSlotId,
    editTimeValue,
    setEditTimeValue,
    editingRawLogId,
    setEditingRawLogId,
    editingRawLogTime,
    setEditingRawLogTime,
    inlineAddOpen,
    setInlineAddOpen,
    inlineAddTime,
    setInlineAddTime,
    inlineAddType,
    setInlineAddType,
    inlineAddNotes,
    setInlineAddNotes,
    editingDayAnalysis,
    editingDayLogs,
    editingSlots,
    currentDayIndex,
    ...actions,
    handlePrevDay,
    handleNextDay,
    handleFillMissingSlotsInModal,
    handleCustomAddPunch: handleCustomAddPunchWrapper,
  };
}
