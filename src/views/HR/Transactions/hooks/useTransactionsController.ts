import { useEffect, useMemo, useState } from 'react';
import { useHR } from '../../../../context/HRContext';
import { useAuth } from '../../../../context/AuthContext';
import { useToast } from '../../../../context/ToastContext';
import { useConfirm } from '../../../../context/ConfirmContext';
import { useResponsiveViewMode } from '../../../../hooks/useResponsiveViewMode';
import type { HRTransaction } from '../../../../types';
import { formatCurrency } from '../../../../utils/formatters';
import {
  computeTransactionsStats,
  filterTransactions,
  getMonthLockReason,
  getSelectableMonths,
  getTransactionTypeMeta,
  isMonthLocked,
  validateTransactionForm,
} from '../utils/transactionsHelpers';
import { localDateISO, localYearMonth } from '../../../../utils/localDate';

/** Encapsulates state, month lock enforcement, duplicate check, responsive viewMode, and CRUD for TransactionsView. */
export function useTransactionsController() {
  const {
    transactions,
    employees,
    payrollRecords,
    saveTransaction,
    deleteTransaction,
  } = useHR();
  const { hasPermission, currentUser } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();

  const [viewMode, setViewMode] = useResponsiveViewMode('hr_transactions_viewMode', 'table');
  const currentYearMonth = useMemo(() => localYearMonth(), []);
  const [selectedMonth, setSelectedMonth] = useState<string>(currentYearMonth);
  const [filterType, setFilterType] = useState<string>('all');
  const [filterEmployeeId, setFilterEmployeeId] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState('');

  const [editingTrans, setEditingTrans] = useState<HRTransaction | null>(null);
  const [isNewTrans, setIsNewTrans] = useState(false);
  const [isSaving, setIsSaving] = useState(false);

  // Close Add/Edit modal on Escape when not actively saving
  useEffect(() => {
    if (!editingTrans) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSaving) {
        setEditingTrans(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [editingTrans, isSaving]);

  const checkMonthLocked = (monthStr?: string) =>
    isMonthLocked(monthStr, currentYearMonth, payrollRecords);

  const checkMonthLockReason = (monthStr?: string) =>
    getMonthLockReason(monthStr, currentYearMonth, payrollRecords);

  const selectableMonths = useMemo(
    () => getSelectableMonths(currentYearMonth, editingTrans?.month),
    [currentYearMonth, editingTrans?.month],
  );

  const filteredTransactions = useMemo(
    () =>
      filterTransactions(transactions, {
        selectedMonth,
        filterType,
        filterEmployeeId,
        searchQuery,
      }),
    [transactions, selectedMonth, filterType, filterEmployeeId, searchQuery],
  );

  const stats = useMemo(() => computeTransactionsStats(filteredTransactions), [filteredTransactions]);

  const handleCreateNew = () => {
    const defaultMonth =
      selectedMonth && !checkMonthLocked(selectedMonth) ? selectedMonth : currentYearMonth;
    setEditingTrans({
      id: `TRANS_${Date.now()}`,
      employeeId: employees[0]?.id || '',
      employeeName: employees[0]?.name || '',
      type: 'advance',
      amount: 0,
      date: localDateISO(),
      month: defaultMonth,
      reason: '',
      status: 'pending',
    });
    setIsNewTrans(true);
  };

  const handleEdit = (t: HRTransaction) => {
    const tMonth = t.month || (t.date ? t.date.slice(0, 7) : '');
    if (checkMonthLocked(tMonth)) {
      toast.warning(
        `لا يمكن تعديل هذه الحركة لأن شهر استحقاقها (${tMonth}) ${checkMonthLockReason(tMonth)}.\n\nلحماية السجلات المحاسبية المعتمدة، لا يمكن تعديل الحركات إلا بعد إلغاء اعتماد مسير ذلك الشهر أولاً من صفحة مسير الرواتب.`,
        6000,
      );
      return;
    }
    setEditingTrans({ ...t });
    setIsNewTrans(false);
  };

  const handleSaveModal = async () => {
    if (!editingTrans) return;
    const validation = validateTransactionForm(editingTrans, currentYearMonth, payrollRecords);
    if (!validation.valid) {
      toast.warning(validation.error, 6000);
      return;
    }

    const transMonth = validation.targetMonth;
    const emp = employees.find(e => String(e.id) === String(editingTrans.employeeId));

    const duplicate = transactions.find(
      t =>
        t.id !== editingTrans.id &&
        String(t.employeeId) === String(editingTrans.employeeId) &&
        t.type === editingTrans.type &&
        Number(t.amount) === Number(editingTrans.amount) &&
        (t.month || (t.date ? t.date.slice(0, 7) : '')) === transMonth &&
        t.status !== 'cancelled',
    );

    if (duplicate) {
      const { label: typeLabel } = getTransactionTypeMeta(editingTrans.type);
      const confirmDup = await confirm({
        title: 'تنبيه منع التكرار والخطأ',
        message:
          `⚠️ تنبيه منع التكرار والخطأ:\n\n` +
          `توجد حركة مالية مسجلة مسبقاً بنفس البيانات تماماً للموظف (${emp?.name || editingTrans.employeeName}):\n` +
          `• النوع: ${typeLabel}\n` +
          `• المبلغ: ${formatCurrency(editingTrans.amount)} د.ل\n` +
          `• شهر الاستحقاق: ${transMonth}\n` +
          `• تاريخ الحركة السابقة: ${duplicate.date}\n\n` +
          `هل أنت متأكد تماماً من رغبتك في تكرار هذه السلفة/الحركة وإضافتها مجدداً؟`,
        confirmLabel: 'نعم، إضافة رغم التكرار',
        variant: 'danger',
      });
      if (!confirmDup) return;
    }

    setIsSaving(true);
    try {
      const updated: HRTransaction = {
        ...editingTrans,
        month: transMonth,
        employeeName: emp?.name || editingTrans.employeeName || 'موظف',
        createdBy: currentUser?.displayName || editingTrans.createdBy || 'المستخدم',
      };
      await saveTransaction(updated);
      setEditingTrans(null);
    } finally {
      setIsSaving(false);
    }
  };

  const handleDelete = async (t: HRTransaction) => {
    const tMonth = t.month || (t.date ? t.date.slice(0, 7) : '');
    if (checkMonthLocked(tMonth)) {
      toast.warning(
        `لا يمكن حذف هذه الحركة لأن شهر استحقاقها (${tMonth}) ${checkMonthLockReason(tMonth)}.\n\nلحماية السجلات المحاسبية، يجب إلغاء اعتماد مسير الرواتب لذلك الشهر أولاً قبل حذف حركاته.`,
        6000,
      );
      return;
    }
    const ok = await confirm({
      title: 'حذف حركة مالية',
      message: `هل أنت متأكد من حذف هذه الحركة بقيمة (${formatCurrency(t.amount)} د.ل) للموظف: ${t.employeeName}؟`,
      confirmLabel: 'حذف الحركة',
      variant: 'danger',
    });
    if (!ok) return;
    await deleteTransaction(t.id);
    toast.success('تم حذف الحركة المالية');
  };

  return {
    employees,
    hasPermission,
    viewMode,
    setViewMode,
    currentYearMonth,
    selectedMonth,
    setSelectedMonth,
    filterType,
    setFilterType,
    filterEmployeeId,
    setFilterEmployeeId,
    searchQuery,
    setSearchQuery,
    selectableMonths,
    filteredTransactions,
    stats,
    checkMonthLocked,
    checkMonthLockReason,
    editingTrans,
    setEditingTrans,
    isNewTrans,
    isSaving,
    handleCreateNew,
    handleEdit,
    handleSaveModal,
    handleDelete,
  };
}
