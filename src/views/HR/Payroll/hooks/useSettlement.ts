import { useState, useEffect } from 'react';
import type {
  HREmployee,
  HREndOfServiceSettlement,
} from '../../../../types';
import type { CalculateSettlementRequest, ServerSettlementResult } from '../../../../api/servicesApi';
import type { SettlementPreviewData } from '../types';
import { useToast } from '../../../../context/ToastContext';
import { useConfirm } from '../../../../context/ConfirmContext';

export interface UseSettlementProps {
  employees: HREmployee[];
  hrRevision: number;
  currentUserDisplayName?: string;
  fetchSettlementCalculation: (
    params: CalculateSettlementRequest,
    signal?: AbortSignal
  ) => Promise<ServerSettlementResult | null>;
  createSettlement: (settlement: HREndOfServiceSettlement) => Promise<unknown>;
  onPrintSettlement: (settlement: HREndOfServiceSettlement) => void;
}

export function useSettlement({
  employees,
  hrRevision,
  currentUserDisplayName,
  fetchSettlementCalculation,
  createSettlement,
  onPrintSettlement,
}: UseSettlementProps) {
  const toast = useToast();
  const confirm = useConfirm();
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
  const [settlementPreview, setSettlementPreview] = useState<SettlementPreviewData | null>(null);
  const [isCalculatingSettlement, setIsCalculatingSettlement] = useState(false);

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
    setSettlementPreview(null);
    setShowSettlementModal(true);
  };

  const closeCreateModal = () => setShowSettlementModal(false);
  const openHistoryModal = () => setViewSettlementsHistoryModal(true);
  const closeHistoryModal = () => setViewSettlementsHistoryModal(false);

  useEffect(() => {
    if (!showSettlementModal || !settlementEmpId) {
      setSettlementPreview(null);
      return;
    }

    const emp = employees.find((e) => e.id === settlementEmpId);
    if (!emp) {
      setSettlementPreview(null);
      return;
    }

    const sDate = settlementDate || new Date().toISOString().slice(0, 10);
    const sMonth = sDate.slice(0, 7);
    const startD = settlementStartDate || `${sMonth}-01`;
    const endD = settlementEndDate || sDate;

    const controller = new AbortController();
    const timer = setTimeout(() => {
      setIsCalculatingSettlement(true);
      fetchSettlementCalculation(
        {
          employeeId: emp.id,
          month: sMonth,
          terminationDate: sDate,
          startDate: startD,
          endDate: endD,
          leaveBalancePayout: Number(settlementLeavePayout) || 0,
          endOfServiceGratuity: Number(settlementGratuity) || 0,
          otherDeductions: Number(settlementOtherDeductions) || 0,
          notes: settlementNotes,
        },
        controller.signal
      )
        .then((res) => {
          if (!controller.signal.aborted && res) {
            setSettlementPreview({
              emp,
              monthAttendance: res.monthAttendance,
              baseSalaryOrRate: res.baseSalaryOrRate,
              earnedSalary: res.earnedSalary,
              overtimeHours: res.overtimeHours,
              overtimeAmount: res.overtimeAmount,
              lateMinutes: res.lateMinutes,
              earlyMinutes: res.earlyMinutes,
              delayDeduction: res.delayDeduction,
              bonuses: res.bonuses,
              allowances: res.allowances,
              advances: res.advances,
              deductions: res.deductions,
              leavePayout: res.leaveBalancePayout,
              gratuity: res.endOfServiceGratuity,
              otherDeds: res.otherDeductions,
              totalAdditions: res.totalAdditions,
              totalDeductions: res.totalDeductions,
              netPayable: res.netPayable,
            });
          }
        })
        .finally(() => {
          if (!controller.signal.aborted) {
            setIsCalculatingSettlement(false);
          }
        });
    }, 180);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [
    showSettlementModal,
    settlementEmpId,
    settlementDate,
    settlementStartDate,
    settlementEndDate,
    settlementLeavePayout,
    settlementGratuity,
    settlementOtherDeductions,
    settlementNotes,
    employees,
    hrRevision,
    fetchSettlementCalculation,
  ]);

  const handleConfirmSaveSettlement = async () => {
    if (!settlementEmpId) {
      toast.warning('يرجى اختيار الموظف ومراجعة الحسابات أولاً');
      return;
    }
    const emp = employees.find((e) => e.id === settlementEmpId);
    if (!emp) {
      toast.warning('يرجى اختيار الموظف ومراجعة الحسابات أولاً');
      return;
    }

    const sDate = settlementDate || new Date().toISOString().slice(0, 10);
    const sMonth = sDate.slice(0, 7);
    const startD = settlementStartDate || `${sMonth}-01`;
    const endD = settlementEndDate || sDate;

    // Authoritative server verification before saving
    const verified = await fetchSettlementCalculation({
      employeeId: emp.id,
      month: sMonth,
      terminationDate: sDate,
      startDate: startD,
      endDate: endD,
      leaveBalancePayout: Number(settlementLeavePayout) || 0,
      endOfServiceGratuity: Number(settlementGratuity) || 0,
      otherDeductions: Number(settlementOtherDeductions) || 0,
      notes: settlementNotes,
    });

    if (!verified) {
      toast.error('تعذر التحقق من حساب المخالصة من الخادم. يرجى المحاولة مجدداً.');
      return;
    }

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
      baseSalaryOrRate: verified.baseSalaryOrRate,
      actualWorkDays: verified.actualWorkDays,
      absentDays: verified.absentDays,
      earnedSalary: verified.earnedSalary,
      overtimeHours: verified.overtimeHours,
      overtimeAmount: verified.overtimeAmount,
      bonuses: verified.bonuses,
      allowances: verified.allowances,
      leaveBalancePayout: verified.leaveBalancePayout,
      endOfServiceGratuity: verified.endOfServiceGratuity,
      totalAdditions: verified.totalAdditions,
      lateMinutes: verified.lateMinutes,
      earlyMinutes: verified.earlyMinutes,
      delayDeduction: verified.delayDeduction,
      advances: verified.advances,
      deductions: verified.deductions,
      otherDeductions: verified.otherDeductions,
      totalDeductions: verified.totalDeductions,
      netPayable: verified.netPayable,
      paymentMethod: settlementPaymentMethod,
      payoutDate: sDate,
      notes: settlementNotes.trim() || undefined,
      approvedAt: new Date().toISOString(),
      approvedBy: currentUserDisplayName || 'المسؤول',
      isSettled: true,
    };

    await createSettlement(settlementObj);
    setShowSettlementModal(false);
    toast.success('تم حفظ واعتماد مخالصة نهاية الخدمة بنجاح');

    const printNow = await confirm({
      title: 'طباعة وثيقة المخالصة',
      message: 'تم حفظ واعتماد مخالصة نهاية الخدمة وإلغاء تنشيط الموظف بنجاح! هل تريد طباعة وثيقة المخالصة الرسمية وإبراء الذمة الآن؟',
      confirmLabel: 'طباعة الآن',
      cancelLabel: 'لاحقاً',
      variant: 'primary',
    });
    if (printNow) {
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
    isCalculatingSettlement,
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
