import { useState, useMemo } from 'react';
import type {
  HREmployee,
  HRTransaction,
  HREndOfServiceSettlement,
  HRMonthAttendanceAnalysis,
} from '../../../../types';
import type { HRSettings } from '../../../../context/HRContext';
import { calculateSettlementPreview } from '../utils/payrollCalculations';
import type { SettlementPreviewData } from '../types';

export interface UseSettlementProps {
  employees: HREmployee[];
  transactions: HRTransaction[];
  hrSettings: HRSettings;
  currentUserDisplayName?: string;
  analyzeMonthAttendance: (
    yearMonthStr: string,
    emp: HREmployee,
    customStartDate?: string,
    customEndDate?: string
  ) => HRMonthAttendanceAnalysis;
  createSettlement: (settlement: HREndOfServiceSettlement) => Promise<unknown>;
  onPrintSettlement: (settlement: HREndOfServiceSettlement) => void;
}

export function useSettlement({
  employees,
  transactions,
  hrSettings,
  currentUserDisplayName,
  analyzeMonthAttendance,
  createSettlement,
  onPrintSettlement,
}: UseSettlementProps) {
  const [showSettlementModal, setShowSettlementModal] = useState(false);
  const [viewSettlementsHistoryModal, setViewSettlementsHistoryModal] = useState(false);

  const [settlementEmpId, setSettlementEmpId] = useState('');
  const [settlementDate, setSettlementDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [settlementStartDate, setSettlementStartDate] = useState('');
  const [settlementEndDate, setSettlementEndDate] = useState('');
  const [settlementReason, setSettlementReason] = useState<
    'resignation' | 'termination' | 'contract_end' | 'mutual_agreement' | 'other'
  >('resignation');
  const [settlementReasonDetails, setSettlementReasonDetails] = useState('');
  const [settlementLeavePayout, setSettlementLeavePayout] = useState<number>(0);
  const [settlementGratuity, setSettlementGratuity] = useState<number>(0);
  const [settlementOtherDeductions, setSettlementOtherDeductions] = useState<number>(0);
  const [settlementPaymentMethod, setSettlementPaymentMethod] = useState('نقداً');
  const [settlementNotes, setSettlementNotes] = useState('');

  const openCreateModal = () => {
    setSettlementEmpId('');
    setSettlementDate(new Date().toISOString().slice(0, 10));
    setSettlementStartDate('');
    setSettlementEndDate('');
    setSettlementLeavePayout(0);
    setSettlementGratuity(0);
    setSettlementOtherDeductions(0);
    setSettlementReason('resignation');
    setSettlementReasonDetails('');
    setSettlementNotes('');
    setShowSettlementModal(true);
  };

  const closeCreateModal = () => setShowSettlementModal(false);
  const openHistoryModal = () => setViewSettlementsHistoryModal(true);
  const closeHistoryModal = () => setViewSettlementsHistoryModal(false);

  const settlementPreview: SettlementPreviewData | null = useMemo(() => {
    if (!settlementEmpId) return null;
    const emp = employees.find((e) => e.id === settlementEmpId);
    if (!emp) return null;

    const sDate = settlementDate || new Date().toISOString().slice(0, 10);
    const sMonth = sDate.slice(0, 7);
    const startD = settlementStartDate || `${sMonth}-01`;
    const endD = settlementEndDate || sDate;

    const monthAttendance = analyzeMonthAttendance(sMonth, emp, startD, endD);

    const empTrans = transactions.filter((t) => {
      if (String(t.employeeId) !== String(emp.id)) return false;
      if (t.status === 'cancelled') return false;
      const tMonth = t.month || (t.date ? t.date.slice(0, 7) : '');
      return tMonth === sMonth;
    });

    return calculateSettlementPreview({
      emp,
      monthAttendance,
      hrSettings,
      empTransactions: empTrans,
      settlementLeavePayout,
      settlementGratuity,
      settlementOtherDeductions,
    });
  }, [
    settlementEmpId,
    settlementDate,
    settlementStartDate,
    settlementEndDate,
    settlementLeavePayout,
    settlementGratuity,
    settlementOtherDeductions,
    employees,
    analyzeMonthAttendance,
    transactions,
    hrSettings,
  ]);

  const handleConfirmSaveSettlement = async () => {
    if (!settlementPreview) {
      alert('يرجى اختيار الموظف ومراجعة الحسابات أولاً');
      return;
    }
    const { emp } = settlementPreview;
    const sDate = settlementDate || new Date().toISOString().slice(0, 10);
    const sMonth = sDate.slice(0, 7);
    const startD = settlementStartDate || `${sMonth}-01`;
    const endD = settlementEndDate || sDate;

    const settlementId = `SETTLE_${emp.id.slice(-4)}_${sDate.replace(/-/g, '')}`;

    const settlementObj: HREndOfServiceSettlement = {
      id: settlementId,
      employeeId: emp.id,
      employeeName: emp.name,
      badgeNumber: emp.badgeNumber,
      deptName: emp.deptName,
      jobTitle: emp.jobTitle,
      settlementDate: sDate,
      month: sMonth,
      startDate: startD,
      endDate: endD,
      reason: settlementReason,
      reasonDetails: settlementReasonDetails.trim() || undefined,
      salaryType: emp.salaryType,
      baseSalaryOrRate: settlementPreview.baseSalaryOrRate,
      actualWorkDays: settlementPreview.monthAttendance?.actualWorkDays || 0,
      absentDays: settlementPreview.monthAttendance?.absentDays || 0,
      earnedSalary: settlementPreview.earnedSalary,
      overtimeHours: settlementPreview.overtimeHours,
      overtimeAmount: settlementPreview.overtimeAmount,
      bonuses: settlementPreview.bonuses,
      allowances: settlementPreview.allowances,
      leaveBalancePayout: settlementPreview.leavePayout,
      endOfServiceGratuity: settlementPreview.gratuity,
      totalAdditions: settlementPreview.totalAdditions,
      lateMinutes: settlementPreview.lateMinutes,
      earlyMinutes: settlementPreview.earlyMinutes,
      delayDeduction: settlementPreview.delayDeduction,
      advances: settlementPreview.advances,
      deductions: settlementPreview.deductions,
      otherDeductions: settlementPreview.otherDeds,
      totalDeductions: settlementPreview.totalDeductions,
      netPayable: settlementPreview.netPayable,
      paymentMethod: settlementPaymentMethod,
      payoutDate: sDate,
      notes: settlementNotes.trim() || undefined,
      approvedAt: new Date().toISOString(),
      approvedBy: currentUserDisplayName || 'المسؤول',
      isSettled: true,
    };

    await createSettlement(settlementObj);
    setShowSettlementModal(false);

    if (
      window.confirm(
        'تم حفظ واعتماد مخالصة نهاية الخدمة وإلغاء تنشيط الموظف بنجاح! هل تريد طباعة وثيقة المخالصة الرسمية وإبراء الذمة الآن؟'
      )
    ) {
      onPrintSettlement(settlementObj);
    }
  };

  return {
    showSettlementModal,
    viewSettlementsHistoryModal,
    settlementEmpId,
    settlementDate,
    settlementStartDate,
    settlementEndDate,
    settlementReason,
    settlementReasonDetails,
    settlementLeavePayout,
    settlementGratuity,
    settlementOtherDeductions,
    settlementPaymentMethod,
    settlementNotes,
    settlementPreview,
    setSettlementEmpId,
    setSettlementDate,
    setSettlementStartDate,
    setSettlementEndDate,
    setSettlementReason,
    setSettlementReasonDetails,
    setSettlementLeavePayout,
    setSettlementGratuity,
    setSettlementOtherDeductions,
    setSettlementPaymentMethod,
    setSettlementNotes,
    openCreateModal,
    closeCreateModal,
    openHistoryModal,
    closeHistoryModal,
    handleConfirmSaveSettlement,
  };
}
