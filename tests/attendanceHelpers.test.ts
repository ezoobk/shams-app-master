import { describe, expect, it } from 'vitest';
import type { HRAttendanceLog, HRDayAttendanceAnalysis, HREmployee, HRShift } from '../src/types';
import {
  buildAttendanceExportRows,
  computeAttendanceStats,
  extractDepartments,
  filterAttendanceRows,
  getAttendanceStatusLabel,
  parseTimeMins,
} from '../src/views/HR/Attendance/utils/attendanceHelpers';
import { buildViewingSlots } from '../src/views/HR/Attendance/utils/attendanceSlotHelpers';

const baseShift: HRShift = {
  id: 'shift-1',
  name: 'الصباحية',
  startTime: '08:00',
  endTime: '16:00',
  lateGraceMinutes: 10,
  earlyGraceMinutes: 10,
  workHours: 8,
};

function makeEmp(overrides: Partial<HREmployee> = {}): HREmployee {
  return {
    id: 'emp-1',
    name: 'أحمد علي',
    badgeNumber: '101',
    deptName: 'الإنتاج',
    isZkLinked: true,
    salaryType: 'monthly',
    basicSalary: 1500,
    dailyRate: 50,
    overtimeMode: 'percent',
    overtimePercent: 150,
    overtimeFixedAmount: 0,
    isActive: true,
    ...overrides,
  };
}

function makeRow(overrides: Partial<HRDayAttendanceAnalysis> = {}): HRDayAttendanceAnalysis {
  return {
    employee: makeEmp(),
    date: '2026-12-01',
    shift: baseShift,
    firstIn: '08:05',
    lastOut: '16:00',
    allPunches: ['08:05', '16:00'],
    workedHours: 8,
    lateMinutes: 0,
    earlyMinutes: 0,
    overtimeHours: 0,
    status: 'present',
    ...overrides,
  };
}

describe('attendanceHelpers pure functions', () => {
  it('filters rows by compound status, search query, department, and ZK linkage', () => {
    const rows: HRDayAttendanceAnalysis[] = [
      makeRow({
        employee: makeEmp({ id: '1', name: 'أحمد سالم', badgeNumber: '101', deptName: 'الحدادة', isZkLinked: true }),
        status: 'present',
      }),
      makeRow({
        employee: makeEmp({ id: '2', name: 'محمود خالد', badgeNumber: '202', deptName: 'الحدادة', isZkLinked: false }),
        status: 'late',
      }),
      makeRow({
        employee: makeEmp({ id: '3', name: 'طارق عمر', badgeNumber: '303', deptName: 'الإدارة', isZkLinked: true }),
        status: 'single_punch',
      }),
      makeRow({
        employee: makeEmp({ id: '4', name: 'عادل حسن', badgeNumber: '404', deptName: 'الإدارة', isZkLinked: true }),
        status: 'absent',
      }),
    ];

    // status === 'present' intentionally includes present, late, and single_punch
    const presentInMetal = filterAttendanceRows(rows, {
      searchQuery: '',
      selectedDept: 'الحدادة',
      statusFilter: 'present',
      selectedZkFilter: 'all',
    });
    expect(presentInMetal.map(r => r.employee.id)).toEqual(['1', '2']);

    // Manual ZK filter + search by name
    const manualOnly = filterAttendanceRows(rows, {
      searchQuery: 'محمود',
      selectedDept: 'all',
      statusFilter: 'present',
      selectedZkFilter: 'manual',
    });
    expect(manualOnly.map(r => r.employee.id)).toEqual(['2']);

    // Search by badge number
    const byBadge = filterAttendanceRows(rows, {
      searchQuery: '303',
      selectedDept: 'all',
      statusFilter: 'all',
      selectedZkFilter: 'zk',
    });
    expect(byBadge.map(r => r.employee.id)).toEqual(['3']);
  });

  it('handles empty lists and records with missing/null/undefined values without NaN or errors', () => {
    expect(
      filterAttendanceRows([], {
        searchQuery: 'x',
        selectedDept: 'all',
        statusFilter: 'all',
        selectedZkFilter: 'all',
      }),
    ).toEqual([]);

    expect(
      computeAttendanceStats([]),
    ).toEqual({ total: 0, present: 0, late: 0, absent: 0, leave: 0, singlePunch: 0 });

    const partialRow = makeRow({
      employee: makeEmp({ id: 'p1', name: 'موظف ناقص', badgeNumber: undefined, deptName: undefined }),
      firstIn: null,
      lastOut: null,
      workedHours: Number.NaN,
      lateMinutes: Number.NaN,
      overtimeHours: Number.NaN,
      status: 'absent',
    });

    const filtered = filterAttendanceRows([partialRow], {
      searchQuery: 'ناقص',
      selectedDept: 'all',
      statusFilter: 'absent',
      selectedZkFilter: 'all',
    });
    expect(filtered).toHaveLength(1);

    const exported = buildAttendanceExportRows([partialRow]);
    expect(exported).toHaveLength(1);
    expect(exported[0]['التأخير (دقيقة)']).toBe(0);
    expect(exported[0]['ساعات العمل']).toBe(0);
    expect(exported[0]['ساعات الإضافي']).toBe(0);
    expect(exported[0]['القسم']).toBe('-');
  });

  it('computes daily summary stats and parses times safely', () => {
    const rows = [
      makeRow({ status: 'present' }),
      makeRow({ status: 'late' }),
      makeRow({ status: 'single_punch' }),
      makeRow({ status: 'leave' }),
      makeRow({ status: 'absent' }),
      makeRow({ status: 'weekend' }),
    ];

    expect(computeAttendanceStats(rows)).toEqual({
      total: 6,
      present: 3, // present + late + single_punch
      late: 1,
      absent: 1,
      leave: 1,
      singlePunch: 1,
    });

    expect(parseTimeMins('08:30')).toBe(510);
    expect(parseTimeMins(null)).toBe(0);
    expect(parseTimeMins(undefined)).toBe(0);
    expect(parseTimeMins('invalid')).toBe(0);
    expect(getAttendanceStatusLabel('single_punch')).toBe('بصمة مفردة');
    expect(extractDepartments([makeEmp({ deptName: 'أ' }), makeEmp({ deptName: undefined }), makeEmp({ deptName: 'أ' })])).toEqual(['أ']);
  });

  it('builds single and split-shift viewing slots cleanly even with missing logs', () => {
    const emp = makeEmp({ id: 'e1' });
    const row = makeRow({ employee: emp, status: 'single_punch' });
    const singleMorningLog: HRAttendanceLog[] = [
      { id: 'l1', userId: 'e1', checkTime: '2026-12-01 08:15:00', checkType: 'I', source: 'zkteco' },
    ];

    const slots = buildViewingSlots({
      viewingEmp: emp,
      viewingRow: row,
      viewingEmpLogs: singleMorningLog,
      empShifts: [baseShift],
    });

    expect(slots).toHaveLength(2);
    expect(slots[0].recordedTime).toBe('08:15');
    expect(slots[1].recordedTime).toBeNull();

    const splitSlots = buildViewingSlots({
      viewingEmp: emp,
      viewingRow: row,
      viewingEmpLogs: [],
      empShifts: [{ ...baseShift, isSplitShift: true, splitBreakStart: '12:00', splitBreakEnd: '15:00', endTime: '19:00' }],
    });
    expect(splitSlots).toHaveLength(4);
    expect(splitSlots.every(s => s.recordedTime === null)).toBe(true);
  });
});
