import type {
  HREmployee,
  HRAttendanceLog,
  HRDayAttendanceAnalysis,
  HRMonthAttendanceAnalysis,
} from '../../../types';

export type ActiveSubTab = 'matrix' | 'timecard';

export type SlotKey = 'p1_in' | 'p1_out' | 'p2_in' | 'p2_out';

export interface ViewingSlot {
  id: string;
  key: string;
  periodName: string;
  periodIndex: number;
  type: 'I' | 'O';
  label: string;
  scheduledTime: string;
  matchedLog?: HRAttendanceLog | null;
  recordedTime?: string | null;
  isManual?: boolean;
  isAutoApproved?: boolean;
}

export interface EmployeeMonthlySummary {
  employee: HREmployee;
  stats: HRMonthAttendanceAnalysis;
}
