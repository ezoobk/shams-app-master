import React, { useState, useMemo, useEffect } from 'react';
import { useHR } from '../../context/HRContext';
import { useAuth } from '../../context/AuthContext';
import { usePrint } from '../../context/PrintContext';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';
import {
  Clock, CheckCircle2, XCircle, AlertCircle,
  Check, X, Printer, Search, Filter,
  ChevronRight, ChevronLeft, RefreshCw
} from 'lucide-react';
import type { HRDetectedOvertimePeriod, HROvertimeRecord } from '../../types';
import { formatCurrency } from '../../utils/formatters';
import { PageHeader } from '../../components/ui/PageHeader';
import { Card, StatCard } from '../../components/ui/Card';
import { Badge } from '../../components/ui/Badge';
import { Button, IconButton } from '../../components/ui/Button';
import { Input } from '../../components/ui/Field';
import { EmptyState } from '../../components/ui/EmptyState';
import { OvertimePeriodCard } from './Overtime/components/OvertimePeriodCard';
import { OvertimeRejectModal } from './Overtime/components/OvertimeRejectModal';

export const OvertimeView: React.FC = () => {
  const {
    fetchDayOvertimePeriods,
    hrRevision,
    saveOvertimeRecord,
    saveOvertimeRecordsBulk,
    deleteOvertimeRecord,
    hrSettings
  } = useHR();
  const { currentUser, hasPermission } = useAuth();
  const { setPrintData } = usePrint();
  const toast = useToast();
  const confirm = useConfirm();

  // Selected date (defaults to today)
  const todayStr = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const [selectedDate, setSelectedDate] = useState<string>(todayStr);

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'pending' | 'approved' | 'rejected'>('all');
  const [minMinutesFilter, setMinMinutesFilter] = useState<'all' | '5' | '10' | '15' | '30'>('5');

  // Modal / Prompt for rejection reason
  const [rejectingPeriod, setRejectingPeriod] = useState<HRDetectedOvertimePeriod | null>(null);
  const [rejectionReasonInput, setRejectionReasonInput] = useState('');

  // Date Navigation Helpers
  const handleDateShift = (days: number) => {
    const d = new Date(selectedDate + 'T00:00:00');
    d.setDate(d.getDate() + days);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    setSelectedDate(`${y}-${m}-${day}`);
  };

  const getDayDetails = (dateStr: string) => {
    const d = new Date(dateStr + 'T00:00:00');
    const dayName = d.toLocaleDateString('ar-LY', { weekday: 'long' });
    const fullDateArabic = d.toLocaleDateString('ar-LY', { day: 'numeric', month: 'long', year: 'numeric' });
    const enDay = d.toLocaleDateString('en-US', { weekday: 'long' });
    const isWeekend = (hrSettings.weekendDays || ['Friday']).includes(enDay);
    return { dayName, fullDateArabic, isWeekend };
  };

  const dayInfo = useMemo(() => getDayDetails(selectedDate), [selectedDate, hrSettings]);

  // Detect periods for selected date (from server engine)
  const [detectedPeriods, setDetectedPeriods] = useState<HRDetectedOvertimePeriod[]>([]);
  const [isLoadingOvertime, setIsLoadingOvertime] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setIsLoadingOvertime(true);
    fetchDayOvertimePeriods(selectedDate, controller.signal)
      .then(periods => {
        if (!controller.signal.aborted && Array.isArray(periods)) {
          setDetectedPeriods(periods);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setIsLoadingOvertime(false);
        }
      });
    return () => controller.abort();
  }, [selectedDate, hrRevision, fetchDayOvertimePeriods]);

  // Filtered periods
  const filteredPeriods = useMemo(() => {
    return detectedPeriods.filter(p => {
      // Status filter
      if (statusFilter !== 'all' && p.status !== statusFilter) return false;

      // Minimum duration filter
      if (minMinutesFilter === '5' && p.actualMinutes < 5) return false;
      if (minMinutesFilter === '10' && p.actualMinutes < 10) return false;
      if (minMinutesFilter === '15' && p.actualMinutes < 15) return false;
      if (minMinutesFilter === '30' && p.actualMinutes < 30) return false;

      // Search query
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const empName = (p.employee.name || '').toLowerCase();
        const badge = String(p.employee.badgeNumber || '').toLowerCase();
        const dept = (p.employee.deptName || '').toLowerCase();
        const label = (p.periodLabel || '').toLowerCase();
        return empName.includes(q) || badge.includes(q) || dept.includes(q) || label.includes(q);
      }

      return true;
    });
  }, [detectedPeriods, statusFilter, minMinutesFilter, searchQuery]);

  // Statistics
  const stats = useMemo(() => {
    let totalHours = 0;
    let totalAmount = 0;

    let approvedHours = 0;
    let approvedAmount = 0;
    let approvedCount = 0;

    let rejectedHours = 0;
    let rejectedAmount = 0;
    let rejectedCount = 0;

    let pendingHours = 0;
    let pendingAmount = 0;
    let pendingCount = 0;

    filteredPeriods.forEach(p => {
      totalHours += p.hours;
      totalAmount += p.amount;

      if (p.status === 'approved') {
        approvedHours += p.hours;
        approvedAmount += p.amount;
        approvedCount++;
      } else if (p.status === 'rejected') {
        rejectedHours += p.hours;
        rejectedAmount += p.amount;
        rejectedCount++;
      } else {
        pendingHours += p.hours;
        pendingAmount += p.amount;
        pendingCount++;
      }
    });

    return {
      totalPeriods: filteredPeriods.length,
      totalHours: Math.round(totalHours * 10) / 10,
      totalAmount: Math.round(totalAmount * 100) / 100,
      approvedHours: Math.round(approvedHours * 10) / 10,
      approvedAmount: Math.round(approvedAmount * 100) / 100,
      approvedCount,
      rejectedHours: Math.round(rejectedHours * 10) / 10,
      rejectedAmount: Math.round(rejectedAmount * 100) / 100,
      rejectedCount,
      pendingHours: Math.round(pendingHours * 10) / 10,
      pendingAmount: Math.round(pendingAmount * 100) / 100,
      pendingCount
    };
  }, [filteredPeriods]);

  // Action: Approve Period
  const handleApprove = async (period: HRDetectedOvertimePeriod) => {
    const record: HROvertimeRecord = {
      id: period.id,
      employeeId: period.employee.id,
      employeeName: period.employee.name,
      badgeNumber: period.employee.badgeNumber,
      date: period.date,
      periodType: period.periodType,
      periodLabel: period.periodLabel,
      punchRange: period.punchRange,
      actualMinutes: period.actualMinutes,
      hours: period.hours,
      hourlyRate: period.hourlyRate,
      overtimeRate: period.overtimeRate,
      amount: period.amount,
      status: 'approved',
      reason: period.reason || period.existingRecord?.reason,
      notes: period.notes || period.existingRecord?.notes,
      reviewedBy: currentUser?.displayName || 'المسؤول',
      reviewedAt: new Date().toISOString()
    };
    await saveOvertimeRecord(record);
  };

  // Action: Open Reject Modal
  const handleOpenReject = (period: HRDetectedOvertimePeriod) => {
    setRejectingPeriod(period);
    setRejectionReasonInput(period.rejectionReason || period.existingRecord?.rejectionReason || '');
  };

  // Action: Confirm Rejection
  const handleConfirmReject = async () => {
    if (!rejectingPeriod) return;
    const record: HROvertimeRecord = {
      id: rejectingPeriod.id,
      employeeId: rejectingPeriod.employee.id,
      employeeName: rejectingPeriod.employee.name,
      badgeNumber: rejectingPeriod.employee.badgeNumber,
      date: rejectingPeriod.date,
      periodType: rejectingPeriod.periodType,
      periodLabel: rejectingPeriod.periodLabel,
      punchRange: rejectingPeriod.punchRange,
      actualMinutes: rejectingPeriod.actualMinutes,
      hours: rejectingPeriod.hours,
      hourlyRate: rejectingPeriod.hourlyRate,
      overtimeRate: rejectingPeriod.overtimeRate,
      amount: rejectingPeriod.amount,
      status: 'rejected',
      reason: rejectingPeriod.reason || rejectingPeriod.existingRecord?.reason,
      rejectionReason: rejectionReasonInput.trim() || 'غير معتمد / بدون تكليف رسمي',
      notes: rejectingPeriod.notes || rejectingPeriod.existingRecord?.notes,
      reviewedBy: currentUser?.displayName || 'المسؤول',
      reviewedAt: new Date().toISOString()
    };
    await saveOvertimeRecord(record);
    setRejectingPeriod(null);
    setRejectionReasonInput('');
  };

  // Action: Reset Period to Pending
  const handleResetToPending = async (period: HRDetectedOvertimePeriod) => {
    if (period.existingRecord) {
      await deleteOvertimeRecord(period.id);
    }
  };

  // Action: Bulk Approve All Pending
  const handleBulkApprove = async () => {
    const pendings = detectedPeriods.filter(p => p.status === 'pending');
    if (pendings.length === 0) {
      toast.info('لا توجد فترات إضافي معلقة بانتظار الاعتماد');
      return;
    }
    const ok = await confirm({
      title: 'اعتماد العمل الإضافي الجماعي',
      message: `هل أنت متأكد من اعتماد جميع فترات الإضافي المعلقة لليوم (${pendings.length} فترة) بإجمالي ${stats.pendingHours} ساعة؟`,
      confirmLabel: 'اعتماد الكل',
      variant: 'primary',
    });
    if (!ok) {
      return;
    }

    const records: HROvertimeRecord[] = pendings.map(p => ({
      id: p.id,
      employeeId: p.employee.id,
      employeeName: p.employee.name,
      badgeNumber: p.employee.badgeNumber,
      date: p.date,
      periodType: p.periodType,
      periodLabel: p.periodLabel,
      punchRange: p.punchRange,
      actualMinutes: p.actualMinutes,
      hours: p.hours,
      hourlyRate: p.hourlyRate,
      overtimeRate: p.overtimeRate,
      amount: p.amount,
      status: 'approved',
      reason: p.reason || p.existingRecord?.reason,
      notes: p.notes || p.existingRecord?.notes,
      reviewedBy: currentUser?.displayName || 'المسؤول',
      reviewedAt: new Date().toISOString()
    }));

    await saveOvertimeRecordsBulk(records);
  };

  // Action: Bulk Reject All Pending
  const handleBulkReject = async () => {
    const pendings = detectedPeriods.filter(p => p.status === 'pending');
    if (pendings.length === 0) {
      toast.info('لا توجد فترات إضافي معلقة للرفض');
      return;
    }
    const reason = window.prompt(
      `هل أنت متأكد من رفض جميع فترات الإضافي المعلقة (${pendings.length} فترة)؟\nسيتم استبعادها تماماً من مسير الرواتب وحفظها للأرشيف.\n\nأدخل سبب الرفض الجماعي (اختياري):`,
      'غير معتمد / بدون تكليف مسبق'
    );
    if (reason === null) return;

    const records: HROvertimeRecord[] = pendings.map(p => ({
      id: p.id,
      employeeId: p.employee.id,
      employeeName: p.employee.name,
      badgeNumber: p.employee.badgeNumber,
      date: p.date,
      periodType: p.periodType,
      periodLabel: p.periodLabel,
      punchRange: p.punchRange,
      actualMinutes: p.actualMinutes,
      hours: p.hours,
      hourlyRate: p.hourlyRate,
      overtimeRate: p.overtimeRate,
      amount: p.amount,
      status: 'rejected',
      rejectionReason: reason.trim() || 'غير معتمد / بدون تكليف مسبق',
      reviewedBy: currentUser?.displayName || 'المسؤول',
      reviewedAt: new Date().toISOString()
    }));

    await saveOvertimeRecordsBulk(records);
  };

  // Action: Print Daily Overtime Sheet
  const handlePrintDailyOvertime = () => {
    setPrintData({
      type: 'HR_OVERTIME_DAILY',
      data: {
        date: selectedDate,
        dayInfo,
        periods: filteredPeriods,
        stats,
        printedBy: currentUser?.displayName || 'المسؤول',
        generatedAt: new Date().toISOString()
      }
    });
  };

  const STATUS_FILTERS = [
    { id: 'all', label: 'الكل', count: detectedPeriods.length },
    { id: 'pending', label: 'بانتظار القرار', count: stats.pendingCount },
    { id: 'approved', label: 'المعتمد', count: stats.approvedCount },
    { id: 'rejected', label: 'المرفوض', count: stats.rejectedCount },
  ] as const;

  const MIN_FILTERS = [
    { id: 'all', label: 'الكل (> 0 د)', title: 'عرض كافة الفترات المرصودة دون أي استثناء' },
    { id: '5', label: '≥ 5 د', title: 'عرض الفترات التي تبلغ 5 دقائق فأكثر (استبعاد البصمات العابرة)' },
    { id: '15', label: '≥ 15 د', title: 'عرض الفترات من ربع ساعة فما فوق' },
    { id: '30', label: '≥ 30 د', title: 'عرض الفترات من نصف ساعة فما فوق' },
  ] as const;

  const pillClass = (active: boolean) =>
    `h-8 whitespace-nowrap rounded-control px-3 text-xs font-bold transition-colors ${
      active ? 'bg-surface-card text-ink shadow-card' : 'text-ink-muted hover:text-ink'
    }`;

  return (
    <div className="space-y-4">
      <PageHeader
        title="معالجة واعتماد العمل الإضافي"
        subtitle="مراجعة وقبول أو رفض فترات العمل الإضافي اليومية بدقة، مع حفظ الفترات المرفوضة للمراجعة واستبعادها من الراتب"
        icon={Clock}
      />

      <div className="flex flex-wrap items-center gap-2">
        <div role="group" aria-label="اختيار اليوم" className="flex w-full items-center gap-1 rounded-control bg-surface-muted p-0.5 sm:w-auto">
          <IconButton icon={ChevronRight} size="sm" label="اليوم التالي" onClick={() => handleDateShift(1)} />
          <input
            type="date"
            value={selectedDate}
            onChange={e => setSelectedDate(e.target.value)}
            aria-label="التاريخ"
            className="h-8 min-w-[8.5rem] flex-1 rounded-control border border-border-subtle bg-surface-card px-2 text-center text-sm font-bold tabular-nums text-ink focus:outline-none focus:ring-2 focus:ring-brand-soft-strong sm:flex-none"
          />
          <IconButton icon={ChevronLeft} size="sm" label="اليوم السابق" onClick={() => handleDateShift(-1)} />
          <Button
            variant="ghost"
            size="sm"
            aria-pressed={selectedDate === todayStr}
            className={selectedDate === todayStr ? 'bg-surface-card text-ink' : ''}
            onClick={() => setSelectedDate(todayStr)}
          >
            اليوم
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              const yest = new Date();
              yest.setDate(yest.getDate() - 1);
              setSelectedDate(yest.toISOString().slice(0, 10));
            }}
          >
            أمس
          </Button>
        </div>

        {hasPermission('hr', 'print') && (
          <Button
            variant="secondary"
            icon={Printer}
            className="w-full sm:ms-auto sm:w-auto"
            onClick={handlePrintDailyOvertime}
            disabled={detectedPeriods.length === 0}
            title="طباعة كشف حركات الإضافي المقبولة والمرفوضة لليوم المحدد"
          >
            طباعة كشف اليوم
          </Button>
        )}
      </div>

      <div className="flex flex-col gap-2 rounded-card bg-surface-muted px-4 py-3 text-xs sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-bold text-ink">
            {dayInfo.dayName}، {dayInfo.fullDateArabic}
          </span>
          <span className="font-mono tabular-nums text-ink-muted" dir="ltr">({selectedDate})</span>
          {dayInfo.isWeekend && <Badge tone="warning">عطلة أسبوعية</Badge>}
        </div>
        <div className="flex flex-wrap items-center gap-2 text-ink-muted">
          {isLoadingOvertime && (
            <Badge tone="info">
              <RefreshCw className="h-3 w-3 animate-spin" aria-hidden /> جاري الجلب...
            </Badge>
          )}
          <span>
            تم اكتشاف: <strong className="font-mono tabular-nums text-ink">{detectedPeriods.length}</strong> فترة إضافي
          </span>
          <span aria-hidden>•</span>
          <span>
            الإجمالي: <strong className="font-mono tabular-nums text-ink">{stats.totalHours}س</strong> (
            {formatCurrency(stats.totalAmount)} د.ل)
          </span>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <StatCard
          label="إجمالي الإضافي المكتشف"
          icon={Clock}
          value={<>{stats.totalHours} <span className="text-xs font-normal text-ink-muted">ساعة</span></>}
          note={`القيمة التقديرية: ${formatCurrency(stats.totalAmount)} د.ل`}
          onClick={() => setStatusFilter('all')}
          active={statusFilter === 'all'}
        />
        <StatCard
          label="المعتمد والمقبول للصرف"
          icon={CheckCircle2}
          value={<span className="text-success-ink">{stats.approvedHours} <span className="text-xs font-normal">ساعة</span></span>}
          note={`المستحق: ${formatCurrency(stats.approvedAmount)} د.ل (${stats.approvedCount} فترة)`}
          noteTone="success"
          onClick={() => setStatusFilter('approved')}
          active={statusFilter === 'approved'}
        />
        <StatCard
          label="المرفوض (مستبعد من الراتب)"
          icon={XCircle}
          value={<span className="text-danger-ink">{stats.rejectedHours} <span className="text-xs font-normal">ساعة</span></span>}
          note={`محفوظ للأرشيف: ${formatCurrency(stats.rejectedAmount)} د.ل (${stats.rejectedCount} فترة)`}
          noteTone="danger"
          onClick={() => setStatusFilter('rejected')}
          active={statusFilter === 'rejected'}
        />
        <StatCard
          label="قيد الانتظار والمراجعة"
          icon={AlertCircle}
          value={<span className="text-warning-ink">{stats.pendingHours} <span className="text-xs font-normal">ساعة</span></span>}
          note={`قيمة معلقة: ${formatCurrency(stats.pendingAmount)} د.ل (${stats.pendingCount} فترة)`}
          onClick={() => setStatusFilter('pending')}
          active={statusFilter === 'pending'}
        />
      </div>

      <Card className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-2">
          <div role="group" aria-label="تصفية حسب الحالة" className="flex max-w-full flex-wrap items-center gap-0.5 rounded-control bg-surface-muted p-0.5">
            {STATUS_FILTERS.map(f => (
              <button
                key={f.id}
                type="button"
                aria-pressed={statusFilter === f.id}
                onClick={() => setStatusFilter(f.id)}
                className={pillClass(statusFilter === f.id)}
              >
                {f.label} <span className="font-mono tabular-nums">({f.count})</span>
              </button>
            ))}
          </div>

          <div role="group" aria-label="الحد الأدنى لمدة الفترة" className="flex max-w-full flex-wrap items-center gap-0.5 rounded-control bg-surface-muted p-0.5">
            <span className="flex items-center gap-1 whitespace-nowrap px-2 text-[11px] font-bold text-ink-muted">
              <Filter className="h-3 w-3" aria-hidden />
              الحد الأدنى:
            </span>
            {MIN_FILTERS.map(f => (
              <button
                key={f.id}
                type="button"
                aria-pressed={minMinutesFilter === f.id}
                onClick={() => setMinMinutesFilter(f.id)}
                className={pillClass(minMinutesFilter === f.id)}
                title={f.title}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <div className="relative w-full sm:w-60">
            <Search className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-ink-muted" aria-hidden />
            <Input
              type="search"
              placeholder="بحث بالموظف أو الكود..."
              aria-label="بحث بالموظف أو الكود"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="ps-9"
            />
          </div>

          {hasPermission('hr', 'payroll') && stats.pendingCount > 0 && (
            <div className="flex shrink-0 items-center gap-2">
              <Button icon={Check} className="flex-1 sm:flex-none" onClick={handleBulkApprove} title="اعتماد جميع فترات الإضافي المعلقة لهذا اليوم">
                قبول الكل ({stats.pendingCount})
              </Button>
              <Button
                variant="secondary"
                icon={X}
                className="flex-1 text-danger-ink hover:bg-danger-soft hover:text-danger-ink sm:flex-none"
                onClick={handleBulkReject}
                title="رفض جميع فترات الإضافي المعلقة لهذا اليوم"
              >
                رفض الكل
              </Button>
            </div>
          )}
        </div>
      </Card>

      <div className="space-y-3">
        {filteredPeriods.map((period, idx) => (
          <OvertimePeriodCard
            key={period.id}
            period={period}
            index={idx}
            onApprove={handleApprove}
            onReject={handleOpenReject}
            onReset={handleResetToPending}
          />
        ))}

        {filteredPeriods.length === 0 && (
          <EmptyState
            icon={Clock}
            title="لا توجد حركات عمل إضافي تطابق الفلاتر"
            description={
              detectedPeriods.length > 0
                ? `توجد ${detectedPeriods.length} فترة إضافي مرصودة لهذا اليوم، لكنها مستبعدة بالفلتر الحالي (الحد الأدنى: ${minMinutesFilter === 'all' ? '0 د' : minMinutesFilter + ' د'}).`
                : `لم تسجل بصمات عمل إضافي قبل أو بعد أوقات الورديات في تاريخ ${dayInfo.fullDateArabic} (⁦${selectedDate}⁩).`
            }
            action={
              detectedPeriods.length > 0 && minMinutesFilter !== 'all' ? (
                <Button variant="soft" onClick={() => setMinMinutesFilter('all')}>
                  عرض كافة الفترات المرصودة ({detectedPeriods.length} فترة)
                </Button>
              ) : undefined
            }
          />
        )}
      </div>

      <OvertimeRejectModal
        period={rejectingPeriod}
        reason={rejectionReasonInput}
        onReasonChange={setRejectionReasonInput}
        onCancel={() => setRejectingPeriod(null)}
        onConfirm={handleConfirmReject}
      />
    </div>
  );
};
