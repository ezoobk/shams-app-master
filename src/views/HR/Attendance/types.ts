import type { HRAttendanceLog } from '../../../types';

export interface AttendanceStats {
  total: number;
  present: number;
  late: number;
  absent: number;
  leave: number;
  singlePunch: number;
}

export interface AttendanceFilterState {
  searchQuery: string;
  selectedDept: string;
  statusFilter: string;
  selectedZkFilter: string;
}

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
