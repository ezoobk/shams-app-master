import type {
  HREmployee,
  HRShift,
  HRAttendanceLog,
  HRLeave,
  HROvertimeRecord,
  HRDayAttendanceAnalysis,
  HRMonthAttendanceAnalysis,
  HRSettings,
} from '../../../src/types/index';
import { analyzeDayAttendance } from './dayEngine';

export interface AnalyzeMonthParams {
  yearMonthStr: string;
  emp: HREmployee;
  shifts: HRShift[];
  logsIndex: Map<string, HRAttendanceLog[]>;
  leaves: HRLeave[];
  overtimeRecords?: HROvertimeRecord[];
  hrSettings: HRSettings;
  customStartDate?: string;
  customEndDate?: string;
}

export function analyzeMonthAttendance({
  yearMonthStr,
  emp,
  shifts,
  logsIndex,
  leaves,
  overtimeRecords = [],
  hrSettings,
  customStartDate,
  customEndDate,
}: AnalyzeMonthParams): HRMonthAttendanceAnalysis {
  let startDate: string;
  let endDate: string;

  if (customStartDate && customEndDate) {
    startDate = customStartDate;
    endDate = customEndDate;
  } else {
    const [year, month] = yearMonthStr.split('-').map(Number);
    const daysInMonth = new Date(year, month, 0).getDate();
    const pad = (n: number) => String(n).padStart(2, '0');
    startDate = `${year}-${pad(month)}-01`;
    endDate = `${year}-${pad(month)}-${pad(daysInMonth)}`;
  }

  let expectedDays = 0;
  let actualWorkDays = 0;
  let absentDays = 0;
  let leaveDays = 0;
  let totalLateMinutes = 0;
  let totalEarlyMinutes = 0;
  let totalOvertimeHours = 0;
  let totalWorkedHours = 0;
  const dailyDetails: HRDayAttendanceAnalysis[] = [];

  const pad = (n: number) => String(n).padStart(2, '0');
  const [sy, sm, sd] = startDate.split('-').map(Number);
  const [ey, em, ed] = endDate.split('-').map(Number);
  const curr = new Date(sy, sm - 1, sd, 12, 0, 0);
  const end = new Date(ey, em - 1, ed, 12, 0, 0);

  while (curr <= end) {
    const dateStr = `${curr.getFullYear()}-${pad(curr.getMonth() + 1)}-${pad(curr.getDate())}`;
    const dayAnalysis = analyzeDayAttendance({
      dateStr,
      emp,
      shifts,
      logsIndex,
      leaves,
      overtimeRecords,
      hrSettings,
    });
    dailyDetails.push(dayAnalysis);

    if (dayAnalysis.status !== 'weekend') {
      expectedDays++;
    }

    if (
      dayAnalysis.status === 'present' ||
      dayAnalysis.status === 'late' ||
      dayAnalysis.status === 'single_punch'
    ) {
      actualWorkDays++;
      totalLateMinutes += dayAnalysis.lateMinutes;
      totalEarlyMinutes += dayAnalysis.earlyMinutes;
      totalOvertimeHours += dayAnalysis.overtimeHours;
      totalWorkedHours += dayAnalysis.workedHours;
    } else if (dayAnalysis.status === 'weekend') {
      if (dayAnalysis.overtimeHours > 0) {
        totalOvertimeHours += dayAnalysis.overtimeHours;
      }
    } else if (dayAnalysis.status === 'leave') {
      leaveDays++;
    } else if (dayAnalysis.status === 'absent') {
      absentDays++;
    }

    curr.setDate(curr.getDate() + 1);
  }

  // Monthly overtime limit cap
  const maxMonthlyOtHours = Number(hrSettings.maxMonthlyOvertimeHours || 0);
  if (maxMonthlyOtHours > 0 && totalOvertimeHours > maxMonthlyOtHours) {
    totalOvertimeHours = maxMonthlyOtHours;
  }

  return {
    expectedDays,
    actualWorkDays,
    absentDays,
    leaveDays,
    totalLateMinutes,
    totalEarlyMinutes,
    totalOvertimeHours: Math.round(totalOvertimeHours * 10) / 10,
    totalWorkedHours: Math.round(totalWorkedHours * 10) / 10,
    dailyDetails,
  };
}
