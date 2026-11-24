import * as XLSX from 'xlsx';
import type {
  HREmployee,
  HRMonthAttendanceAnalysis,
} from '../../../../types';
import type { EmployeeMonthlySummary } from '../types';

export function useMonthlyReportActions() {
  const exportMatrixExcel = (filteredMatrix: EmployeeMonthlySummary[], selectedMonth: string) => {
    const data = filteredMatrix.map((item, idx) => ({
      'م': idx + 1,
      'طريقة التحضير': item.employee.isZkLinked === false ? 'غير مربوط (معتمد / يدوي)' : 'جهاز البصمة',
      'كود البصمة': item.employee.isZkLinked === false ? 'بدون بصمة' : item.employee.badgeNumber || '-',
      'اسم الموظف': item.employee.name,
      'نظام الراتب': item.employee.salaryType === 'daily' ? 'يومية' : 'راتب شهري',
      'القسم': item.employee.deptName || 'عام',
      'الوظيفة': item.employee.jobTitle || 'موظف',
      'أيام العمل المقررة': item.stats.expectedDays,
      'أيام الحضور الفعلية': item.stats.actualWorkDays,
      'أيام الغياب': item.stats.absentDays,
      'أيام الإجازة': item.stats.leaveDays,
      'إجمالي دقائق التأخير': item.stats.totalLateMinutes,
      'إجمالي دقائق الخروج المبكر': item.stats.totalEarlyMinutes || 0,
      'إجمالي ساعات الإضافي': item.stats.totalOvertimeHours,
      'إجمالي ساعات العمل': item.stats.totalWorkedHours,
    }));

    const ws = XLSX.utils.json_to_sheet(data);
    ws['!dir'] = 'rtl';
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, `حضور_شهري_${selectedMonth}`);
    XLSX.writeFile(wb, `كشف_حضور_شهري_${selectedMonth}.xlsx`);
  };

  const exportTimecardExcel = (
    selectedEmployee: HREmployee | undefined,
    employeeTimecardData: HRMonthAttendanceAnalysis | null,
    selectedMonth: string
  ) => {
    if (!selectedEmployee || !employeeTimecardData) return;

    const data = employeeTimecardData.dailyDetails.map((day, idx) => ({
      'اليوم': idx + 1,
      'التاريخ': day.date,
      'اليوم بالأسبوع': new Date(day.date + 'T00:00:00').toLocaleDateString('ar-LY', { weekday: 'long' }),
      'الوردية': day.shift.name,
      'دخول (فترة 1)': day.morningIn || (day.firstIn && !day.eveningIn ? day.firstIn : '-'),
      'خروج (فترة 1)': day.morningOut || '-',
      'دخول (فترة 2)': day.eveningIn || '-',
      'خروج (فترة 2)': day.eveningOut || (day.lastOut && day.lastOut !== day.morningIn ? day.lastOut : '-'),
      'التأخير (دقيقة)': day.lateMinutes || 0,
      'الخروج المبكر (دقيقة)': day.earlyMinutes || 0,
      'الإضافي (ساعة)': day.overtimeHours || 0,
      'ساعات العمل': day.workedHours || 0,
      'الحالة':
        day.status === 'present'
          ? 'حاضر'
          : day.status === 'late'
            ? 'متأخر'
            : day.status === 'single_punch'
              ? `بصمة ناقصة (خصم ${(day.missingPunchPenaltyMinutes || 0) / 60}س)`
              : day.status === 'leave'
                ? 'إجازة'
                : day.status === 'weekend'
                  ? 'عطلة أسبوعية'
                  : 'غائب',
    }));

    const ws = XLSX.utils.json_to_sheet(data);
    ws['!dir'] = 'rtl';
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, `بطاقة_${selectedEmployee.name}`);
    XLSX.writeFile(wb, `بطاقة_حضور_${selectedEmployee.name}_${selectedMonth}.xlsx`);
  };

  const handlePrintTimecard = (
    selectedEmployee: HREmployee | undefined,
    employeeTimecardData: HRMonthAttendanceAnalysis | null,
    selectedMonth: string,
    currentUser: { displayName?: string; username?: string } | null | undefined,
    setPrintData: (val: { type: string; data: unknown } | null) => void
  ) => {
    if (!selectedEmployee || !employeeTimecardData) return;
    setPrintData({
      type: 'HR_TIMECARD',
      data: {
        employee: selectedEmployee,
        month: selectedMonth,
        stats: employeeTimecardData,
        dailyDetails: employeeTimecardData.dailyDetails,
        printedBy: currentUser?.displayName || currentUser?.username || 'المستخدم',
      },
    });
  };

  return {
    exportMatrixExcel,
    exportTimecardExcel,
    handlePrintTimecard,
  };
}
