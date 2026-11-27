import { useState } from 'react';
import * as XLSX from 'xlsx';
import type {
  HRPayrollRecord,
  HRPayrollItem,
  HREmployee,
  HRTransaction,
  HREndOfServiceSettlement,
  HRMonthAttendanceAnalysis,
  PrintData,
} from '../../../../types';
import type { PayrollTotals } from '../types';
import { useToast } from '../../../../context/ToastContext';
import { useConfirm } from '../../../../context/ConfirmContext';

export interface UsePayrollActionsProps {
  setPrintData: (data: PrintData | null) => void;
  finalizePayroll: (record: HRPayrollRecord) => Promise<unknown>;
  deletePayrollRecord: (month: string) => Promise<unknown>;
  currentUserDisplayName?: string;
  hasPermission: (module: string, action: string) => boolean;
}

export function usePayrollActions({
  setPrintData,
  finalizePayroll,
  deletePayrollRecord,
  currentUserDisplayName,
}: UsePayrollActionsProps) {
  const toast = useToast();
  const confirm = useConfirm();
  const [showApproveModal, setShowApproveModal] = useState(false);
  const [showPrintDropdown, setShowPrintDropdown] = useState(false);
  const [viewHistoryModal, setViewHistoryModal] = useState(false);
  const [inspectingItem, setInspectingItem] = useState<HRPayrollItem | null>(null);

  const [approvalNotes, setApprovalNotes] = useState('');
  const [payoutDate, setPayoutDate] = useState('');
  const [paymentMethod, setPaymentMethod] = useState('نقداً');

  const exportToExcel = (items: HRPayrollItem[], selectedMonth: string) => {
    if (!selectedMonth) return;
    const data = items.map((item, idx) => ({
      م: idx + 1,
      'كود البصمة': item.badgeNumber || 'بدون بصمة',
      'اسم الموظف': item.employeeName,
      القسم: item.deptName,
      'المسمى الوظيفي': item.jobTitle,
      'نظام الراتب': item.salaryType === 'daily' ? 'يومية' : 'راتب شهري',
      'الأساسي / اليومية': item.baseSalaryOrRate,
      'أيام الحضور': item.actualWorkDays,
      'أيام الغياب': item.absentDays,
      'دقائق التأخير': item.lateMinutes || 0,
      'دقائق الخروج المبكر': item.earlyMinutes || 0,
      'خصم التأخير والخروج (د.ل)':
        item.delayDeduction ?? (item.lateDeduction || 0) + (item.earlyDeduction || 0),
      'ساعات الإضافي': item.overtimeHours,
      'قيمة الإضافي (د.ل)': item.overtimeAmount,
      'المكافآت (د.ل)': item.bonuses || 0,
      'البدلات (د.ل)': item.allowances || 0,
      'إجمالي الزيادات والبدلات (د.ل)': (item.bonuses || 0) + (item.allowances || 0),
      'السلفيات (د.ل)': item.advances || 0,
      'الخصومات الجزائية (د.ل)': item.deductions || 0,
      'إجمالي السلفيات والخصومات (د.ل)': (item.advances || 0) + (item.deductions || 0),
      'صافي المرتب المستحق (د.ل)': item.netSalary,
    }));

    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, `مسير_${selectedMonth}`);
    XLSX.writeFile(wb, `مسير_رواتب_${selectedMonth}.xlsx`);
  };

  const handlePrintMaster = (
    selectedMonth: string,
    startDate: string,
    endDate: string,
    items: HRPayrollItem[],
    totals: PayrollTotals,
    notes: string
  ) => {
    if (!selectedMonth) return;
    setPrintData({
      type: 'HR_PAYROLL',
      data: {
        month: selectedMonth,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        items,
        totals,
        notes,
        generatedAt: new Date().toISOString(),
        printedBy: currentUserDisplayName || 'المستخدم',
      },
    });
  };

  const handlePrintPayslips = async (
    selectedMonth: string,
    startDate: string,
    endDate: string,
    targetItems: HRPayrollItem[],
    employees: HREmployee[],
    fetchMonthAttendanceBatch: (
      yearMonth: string,
      periodStart?: string,
      periodEnd?: string
    ) => Promise<Record<string, HRMonthAttendanceAnalysis>>,
    getEmployeeTransactions: (empId: string) => HRTransaction[],
    existingFinalized: HRPayrollRecord | null
  ) => {
    if (!selectedMonth) return;
    if (targetItems.length === 0) {
      toast.warning('لا توجد بيانات موظفين للطباعة');
      return;
    }

    const batchMap = await fetchMonthAttendanceBatch(
      selectedMonth,
      startDate || undefined,
      endDate || undefined
    );

    const slips = targetItems.map((item) => {
      const fallbackEmp: HREmployee = {
        id: item.employeeId,
        name: item.employeeName,
        badgeNumber: item.badgeNumber,
        deptName: item.deptName,
        jobTitle: item.jobTitle,
        salaryType: item.salaryType,
        basicSalary: item.baseSalaryOrRate,
        dailyRate: item.baseSalaryOrRate,
        overtimeMode: 'general',
        overtimePercent: 125,
        overtimeFixedAmount: 0,
        isActive: true,
      };
      const emp = employees.find((e) => String(e.id) === String(item.employeeId)) || fallbackEmp;
      const monthAttendance = batchMap[emp.id] || null;
      const empTransactions = getEmployeeTransactions(item.employeeId);

      return {
        employee: emp,
        item,
        stats: monthAttendance || {},
        dailyDetails: monthAttendance?.dailyDetails || [],
        transactions: empTransactions,
      };
    });

    setPrintData({
      type: 'HR_PAYSLIPS',
      data: {
        month: selectedMonth,
        startDate: startDate || undefined,
        endDate: endDate || undefined,
        notes: existingFinalized?.notes || approvalNotes,
        payoutDate: existingFinalized?.payoutDate || payoutDate,
        paymentMethod: existingFinalized?.paymentMethod || paymentMethod,
        generatedAt: new Date().toISOString(),
        printedBy: currentUserDisplayName || 'المستخدم',
        slips,
      },
    });
  };

  const handlePrintSettlement = (settlement: HREndOfServiceSettlement) => {
    setPrintData({
      type: 'HR_SETTLEMENT',
      data: {
        settlement,
        generatedAt: new Date().toISOString(),
        printedBy: currentUserDisplayName || 'المستخدم',
      },
    });
  };

  const handleOpenApproveModal = (existingFinalized: HRPayrollRecord | null) => {
    if (existingFinalized) {
      setApprovalNotes(existingFinalized.notes || '');
      setPayoutDate(existingFinalized.payoutDate || '');
      setPaymentMethod(existingFinalized.paymentMethod || 'نقداً');
    }
    setShowApproveModal(true);
  };

  const handleConfirmFinalize = async (
    selectedMonth: string,
    startDate: string,
    endDate: string,
    existingFinalized: HRPayrollRecord | null,
    livePayrollItems: HRPayrollItem[],
    totals: PayrollTotals,
    onSuccess: () => void
  ) => {
    if (!selectedMonth) return;

    const record: HRPayrollRecord = {
      id: `PAYROLL_${selectedMonth}`,
      month: selectedMonth,
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      generatedAt: existingFinalized?.generatedAt || new Date().toISOString(),
      approvedAt: new Date().toISOString(),
      approvedBy: currentUserDisplayName || 'المسؤول',
      notes: approvalNotes.trim() || undefined,
      payoutDate: payoutDate || undefined,
      paymentMethod: paymentMethod || 'نقداً',
      data: livePayrollItems,
      totalBase: totals.totalBase,
      totalOvertime: totals.totalOvertime,
      totalBonuses: totals.totalAdditions,
      totalAdvances: totals.totalAdvAndDed,
      totalDelayDeductions: totals.totalDelayDeductions,
      totalNet: totals.totalNet,
      totalDeductions: totals.totalAdvAndDed + totals.totalDelayDeductions,
      totalAdditions: totals.totalOvertime + totals.totalAdditions,
      isApproved: true,
    };

    await finalizePayroll(record);
    setShowApproveModal(false);
    onSuccess();
  };

  const handleUnfinalize = async (selectedMonth: string, onSuccess: () => void) => {
    if (!selectedMonth) return;
    const ok = await confirm({
      title: 'إلغاء اعتماد مسير الرواتب',
      message: `هل أنت متأكد من إلغاء اعتماد مسير شهر (${selectedMonth})؟ سيتم تحويله إلى مسودة حية قابلة للاحتساب والتعديل المباشر.`,
      confirmLabel: 'إلغاء الاعتماد',
      variant: 'danger',
    });
    if (!ok) return;

    await deletePayrollRecord(selectedMonth);
    toast.success('تم إلغاء اعتماد مسير الشهر وإعادته لمسودة');
    onSuccess();
  };

  return {
    showApproveModal,
    showPrintDropdown,
    viewHistoryModal,
    inspectingItem,
    approvalNotes,
    payoutDate,
    paymentMethod,
    setShowApproveModal,
    setShowPrintDropdown,
    setViewHistoryModal,
    setInspectingItem,
    setApprovalNotes,
    setPayoutDate,
    setPaymentMethod,
    exportToExcel,
    handlePrintMaster,
    handlePrintPayslips,
    handlePrintSettlement,
    handleOpenApproveModal,
    handleConfirmFinalize,
    handleUnfinalize,
  };
}
