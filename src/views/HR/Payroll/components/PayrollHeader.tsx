import React from 'react';
import {
  CheckCircle2,
  ChevronDown,
  Download,
  FileCheck,
  FileText,
  History,
  Layers,
  Printer,
  ShieldCheck,
  Sparkles,
  UserX,
} from 'lucide-react';
import type { HRPayrollRecord } from '../../../../types';
import { formatMonthArabic } from '../utils/payrollCalculations';
import { PageHeader } from '../../../../components/ui/PageHeader';
import { Badge } from '../../../../components/ui/Badge';
import { Button } from '../../../../components/ui/Button';
import { Select } from '../../../../components/ui/Field';

export interface PayrollHeaderProps {
  selectedMonth: string;
  currentYearMonth: string;
  availableMonths: string[];
  existingFinalized: HRPayrollRecord | null;
  isLiveMode: boolean;
  payrollRecordsCount: number;
  settlementsCount: number;
  hasPrintPermission: boolean;
  hasPayrollPermission: boolean;
  showPrintDropdown: boolean;
  onSelectMonth: (month: string) => void;
  onOpenHistoryModal: () => void;
  onOpenCreateSettlementModal: () => void;
  onOpenSettlementsHistoryModal: () => void;
  onExportExcel: () => void;
  onTogglePrintDropdown: () => void;
  onClosePrintDropdown: () => void;
  onPrintMaster: () => void;
  onPrintPayslips: () => void;
  onOpenApproveModal: () => void;
}

export const PayrollHeader: React.FC<PayrollHeaderProps> = ({
  selectedMonth,
  currentYearMonth,
  availableMonths,
  existingFinalized,
  isLiveMode,
  payrollRecordsCount,
  settlementsCount,
  hasPrintPermission,
  hasPayrollPermission,
  showPrintDropdown,
  onSelectMonth,
  onOpenHistoryModal,
  onOpenCreateSettlementModal,
  onOpenSettlementsHistoryModal,
  onExportExcel,
  onTogglePrintDropdown,
  onClosePrintDropdown,
  onPrintMaster,
  onPrintPayslips,
  onOpenApproveModal,
}) => {
  const isApproved = Boolean(existingFinalized) && !isLiveMode;

  return (
    <div className="space-y-3">
      <PageHeader
        title="مسير الرواتب والمستحقات الشهرية"
        subtitle="احتساب دقيق للرواتب بربط أيام الحضور، وساعات العمل الإضافي، والتأخير، والغياب، والسلفيات والبدلات"
        icon={FileText}
      />

      <div className="flex flex-wrap items-center gap-2">
        <Select
          aria-label="شهر المسير"
          value={selectedMonth}
          onChange={e => onSelectMonth(e.target.value)}
          className="w-full font-bold sm:w-72"
        >
          <option value="">-- اختر شهر المسير --</option>
          {availableMonths.map(ym => (
            <option key={ym} value={ym}>
              {ym === currentYearMonth ? `★ ${formatMonthArabic(ym)} - الشهر الحالي` : formatMonthArabic(ym)}
            </option>
          ))}
        </Select>

        {selectedMonth &&
          (isApproved ? (
            <Badge tone="success">
              <CheckCircle2 className="h-3.5 w-3.5" aria-hidden />
              معتمد رسمياً
            </Badge>
          ) : (
            <Badge tone="warning">
              <Sparkles className="h-3.5 w-3.5" aria-hidden />
              مسودة احتساب مباشر
            </Badge>
          ))}

        <div className="flex w-full flex-wrap items-center gap-2 sm:ms-auto sm:w-auto">
          <Button variant="ghost" icon={History} onClick={onOpenHistoryModal} title="استعراض المسيرات السابقة المعتمدة">
            السجلات ({payrollRecordsCount})
          </Button>
          <Button
            variant="ghost"
            icon={FileCheck}
            onClick={onOpenSettlementsHistoryModal}
            title="استعراض سجل المخالصات وتصفية المستحقات السابقة"
          >
            المخالصات ({settlementsCount})
          </Button>
          <Button
            variant="secondary"
            icon={UserX}
            onClick={onOpenCreateSettlementModal}
            title="إجراء تسوية ومخالصة نهاية خدمة فردية لموظف (إبراء ذمة مالي وقانوني)"
          >
            مخالصة نهاية خدمة
          </Button>

          {selectedMonth && (
            <>
              <Button variant="secondary" icon={Download} onClick={onExportExcel} title="تصدير كشف المسير لملف Excel">
                Excel
              </Button>

              {hasPrintPermission && (
                <div className="relative">
                  <Button
                    variant="secondary"
                    icon={Printer}
                    iconEnd={ChevronDown}
                    aria-haspopup="menu"
                    aria-expanded={showPrintDropdown}
                    onClick={onTogglePrintDropdown}
                  >
                    طباعة
                  </Button>

                  {showPrintDropdown && (
                    <>
                      <div className="fixed inset-0 z-40" onClick={onClosePrintDropdown} aria-hidden />
                      <div
                        role="menu"
                        className="absolute end-0 z-50 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-card border border-border-subtle bg-surface-card py-1.5 text-start shadow-overlay"
                      >
                        <div className="flex items-center justify-between border-b border-border-subtle px-4 py-2">
                          <span className="text-xs font-bold text-ink">مستندات وخيارات الطباعة</span>
                          <span className="text-[10px] text-ink-muted">{formatMonthArabic(selectedMonth)}</span>
                        </div>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            onClosePrintDropdown();
                            onPrintMaster();
                          }}
                          className="flex w-full items-start gap-3 px-4 py-3 text-start transition-colors hover:bg-surface-muted"
                        >
                          <span className="mt-0.5 rounded-control bg-info-soft p-2 text-info-ink">
                            <FileText className="h-4 w-4" aria-hidden />
                          </span>
                          <span>
                            <span className="block text-xs font-bold text-ink">كشف مسير الرواتب العام (الإجمالي)</span>
                            <span className="mt-0.5 block text-[11px] leading-snug text-ink-muted">
                              جدول إجمالي شامل لجميع العاملين للاعتماد وتوقيع الاستلام
                            </span>
                          </span>
                        </button>
                        <button
                          type="button"
                          role="menuitem"
                          onClick={() => {
                            onClosePrintDropdown();
                            onPrintPayslips();
                          }}
                          className="flex w-full items-start gap-3 px-4 py-3 text-start transition-colors hover:bg-surface-muted"
                        >
                          <span className="mt-0.5 rounded-control bg-success-soft p-2 text-success-ink">
                            <Layers className="h-4 w-4" aria-hidden />
                          </span>
                          <span>
                            <span className="flex flex-wrap items-center gap-1.5 text-xs font-bold text-ink">
                              قسائم الرواتب الفردية <Badge tone="success">ورقة منفصلة لكل موظف</Badge>
                            </span>
                            <span className="mt-0.5 block text-[11px] leading-snug text-ink-muted">
                              طباعة ورقة منفصلة لكل موظف تشمل الراتب والاستقطاعات والبدلات وكشف الحضور
                            </span>
                          </span>
                        </button>
                      </div>
                    </>
                  )}
                </div>
              )}

              {hasPayrollPermission && (
                <Button icon={ShieldCheck} onClick={onOpenApproveModal}>
                  {isApproved ? 'تعديل الاعتماد' : 'اعتماد المسير'}
                </Button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
