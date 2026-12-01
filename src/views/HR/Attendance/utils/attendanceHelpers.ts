import type { HRDayAttendanceAnalysis, HREmployee } from '../../../../types';
import type { AttendanceFilterState, AttendanceStats } from '../types';

/** Formats a Date to local YYYY-MM-DD without UTC off-by-one shifts. */
export function getLocalTodayISO(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/** Shifts a YYYY-MM-DD string by deltaDays (+1 or -1) cleanly. */
export function shiftISODate(dateStr: string, deltaDays: number): string {
  const parsed = new Date(dateStr);
  if (Number.isNaN(parsed.getTime())) {
    return getLocalTodayISO();
  }
  parsed.setDate(parsed.getDate() + deltaDays);
  return parsed.toISOString().slice(0, 10);
}

/** Parses an "HH:mm" time string safely into total minutes from midnight. */
export function parseTimeMins(t?: string | null): number {
  if (!t || typeof t !== 'string') return 0;
  const parts = t.split(':');
  const h = Number(parts[0]);
  const m = Number(parts[1]);
  return (Number.isFinite(h) ? h : 0) * 60 + (Number.isFinite(m) ? m : 0);
}

/** Extracts unique non-empty department names from employees. */
export function extractDepartments(employees: HREmployee[] | null | undefined): string[] {
  if (!Array.isArray(employees)) return [];
  const depts = new Set<string>();
  employees.forEach(e => {
    if (e?.deptName) depts.add(e.deptName);
  });
  return Array.from(depts);
}

/** Applies compound search, department, status, and ZK mode filters cleanly with null safety. */
export function filterAttendanceRows(
  rows: HRDayAttendanceAnalysis[] | null | undefined,
  filters: AttendanceFilterState,
): HRDayAttendanceAnalysis[] {
  if (!Array.isArray(rows) || rows.length === 0) return [];
  const query = (filters.searchQuery || '').trim().toLowerCase();
  const dept = filters.selectedDept || 'all';
  const status = filters.statusFilter || 'all';
  const zkFilter = filters.selectedZkFilter || 'all';

  return rows.filter(row => {
    if (!row || !row.employee) return false;

    const empName = String(row.employee.name || '').toLowerCase();
    const badge = String(row.employee.badgeNumber ?? '');
    const matchSearch = !query || empName.includes(query) || badge.includes(query);

    const matchDept = dept === 'all' || row.employee.deptName === dept;

    const matchStatus =
      status === 'all' ||
      (status === 'present' &&
        (row.status === 'present' || row.status === 'late' || row.status === 'single_punch')) ||
      row.status === status;

    const matchZk =
      zkFilter === 'all' ||
      (zkFilter === 'zk' && row.employee.isZkLinked !== false) ||
      (zkFilter === 'manual' && row.employee.isZkLinked === false);

    return matchSearch && matchDept && matchStatus && matchZk;
  });
}

/** Computes KPI summary totals across all analyzed attendance rows for the selected day. */
export function computeAttendanceStats(
  rows: HRDayAttendanceAnalysis[] | null | undefined,
): AttendanceStats {
  if (!Array.isArray(rows) || rows.length === 0) {
    return { total: 0, present: 0, late: 0, absent: 0, leave: 0, singlePunch: 0 };
  }

  let present = 0;
  let late = 0;
  let absent = 0;
  let leave = 0;
  let singlePunch = 0;

  rows.forEach(r => {
    if (!r) return;
    if (r.status === 'present') present++;
    else if (r.status === 'late') {
      present++;
      late++;
    } else if (r.status === 'single_punch') {
      present++;
      singlePunch++;
    } else if (r.status === 'leave') {
      leave++;
    } else if (r.status === 'absent') {
      absent++;
    }
  });

  return {
    total: rows.length,
    present,
    late,
    absent,
    leave,
    singlePunch,
  };
}

/** Maps attendance status codes to localized Arabic labels. */
export function getAttendanceStatusLabel(status?: string | null): string {
  switch (status) {
    case 'present':
      return 'حاضر';
    case 'late':
      return 'متأخر';
    case 'single_punch':
      return 'بصمة مفردة';
    case 'leave':
      return 'إجازة';
    case 'weekend':
      return 'عطلة';
    default:
      return 'غائب';
  }
}

/** Builds structured Excel export rows matching the exact Arabic column schema. */
export function buildAttendanceExportRows(
  rows: HRDayAttendanceAnalysis[] | null | undefined,
): Record<string, string | number>[] {
  if (!Array.isArray(rows)) return [];
  return rows.map((r, i) => ({
    'م': i + 1,
    'طريقة التحضير': r.employee?.isZkLinked === false ? 'غير مربوط (يدوي / معتمد)' : 'جهاز البصمة',
    'رقم البصمة': r.employee?.isZkLinked === false ? 'بدون بصمة' : (r.employee?.badgeNumber || '-'),
    'اسم الموظف': r.employee?.name || '-',
    'نظام الراتب': r.employee?.salaryType === 'daily' ? 'يومية' : 'راتب شهري',
    'القسم': r.employee?.deptName || '-',
    'المسمى الوظيفي': r.employee?.jobTitle || '-',
    'الوردية': r.shift?.name || '-',
    'أول بصمة (حضور)': r.firstIn || '-',
    'آخر بصمة (انصراف)': r.lastOut || '-',
    'التأخير (دقيقة)': Number(r.lateMinutes) || 0,
    'ساعات العمل': Number(r.workedHours) || 0,
    'ساعات الإضافي': Number(r.overtimeHours) || 0,
    'الحالة': getAttendanceStatusLabel(r.status),
  }));
}
