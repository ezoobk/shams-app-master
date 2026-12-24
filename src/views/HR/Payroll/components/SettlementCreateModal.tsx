import React from 'react';
import { Check, ShieldCheck, UserX } from 'lucide-react';
import type { HREmployee } from '../../../../types';
import { formatCurrency } from '../../../../utils/formatters';
import type { SettlementPreviewData } from '../types';
import { SettlementFinancialBreakdown } from './SettlementFinancialBreakdown';
import { Modal } from '../../../../components/ui/Modal';
import { Button } from '../../../../components/ui/Button';
import { Field, Input, MultilineInput, Select } from '../../../../components/ui/Field';
import { localDateISO } from '../../../../utils/localDate';

type SettlementReason = 'resignation' | 'termination' | 'contract_end' | 'mutual_agreement' | 'other';

export interface SettlementCreateModalProps {
  employees: HREmployee[];
  settlementEmpId: string;
  settlementDate: string;
  settlementStartDate: string;
  settlementEndDate: string;
  settlementReason: SettlementReason;
  settlementReasonDetails: string;
  settlementLeavePayout: number;
  settlementGratuity: number;
  settlementOtherDeductions: number;
  settlementPaymentMethod: string;
  settlementNotes: string;
  settlementPreview: SettlementPreviewData | null;
  onEmpIdChange: (id: string) => void;
  onDateChange: (date: string) => void;
  onStartDateChange: (date: string) => void;
  onEndDateChange: (date: string) => void;
  onReasonChange: (reason: SettlementReason) => void;
  onReasonDetailsChange: (details: string) => void;
  onLeavePayoutChange: (val: number) => void;
  onGratuityChange: (val: number) => void;
  onOtherDeductionsChange: (val: number) => void;
  onPaymentMethodChange: (method: string) => void;
  onNotesChange: (notes: string) => void;
  onClose: () => void;
  onConfirm: () => void;
}

const InfoPair: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div>
    <dt className="text-ink-muted">{label}</dt>
    <dd className="mt-0.5 font-bold text-ink">{children}</dd>
  </div>
);

export const SettlementCreateModal: React.FC<SettlementCreateModalProps> = ({
  employees,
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
  onEmpIdChange,
  onDateChange,
  onStartDateChange,
  onEndDateChange,
  onReasonChange,
  onReasonDetailsChange,
  onLeavePayoutChange,
  onGratuityChange,
  onOtherDeductionsChange,
  onPaymentMethodChange,
  onNotesChange,
  onClose,
  onConfirm,
}) => (
  <Modal
    isOpen
    onClose={onClose}
    closeOnBackdrop={false}
    size="xl"
    title={
      <span className="flex items-center gap-2">
        <UserX className="h-5 w-5 text-warning-ink" aria-hidden />
        مخالصة وتصفية مستحقات نهاية خدمة (إبراء ذمة)
      </span>
    }
    description="تسوية مستحقات الموظف المنقطع أو المنتهية خدماته بشكل فردي وفوري دون تضارب مع المسير الشهري العام"
    footer={
      <>
        <Button variant="ghost" onClick={onClose}>
          إلغاء
        </Button>
        <Button icon={Check} onClick={onConfirm} disabled={!settlementPreview}>
          تأكيد واعتماد المخالصة رسمياً
        </Button>
      </>
    }
  >
    <div className="space-y-4 text-xs">
      <section className="space-y-3">
        <Field label="اختيار الموظف المراد تصفية مستحقاته" required>
          {({ id }) => (
            <Select
              id={id}
              data-autofocus
              value={settlementEmpId}
              onChange={e => {
                const empId = e.target.value;
                onEmpIdChange(empId);
                if (empId) {
                  const curDate = settlementDate || localDateISO();
                  const curMonth = curDate.slice(0, 7);
                  onStartDateChange(`${curMonth}-01`);
                  onEndDateChange(curDate);
                }
              }}
              className="font-bold"
            >
              <option value="">-- اختر الموظف من القائمة --</option>
              {employees.map(emp => (
                <option key={emp.id} value={emp.id}>
                  {emp.name} ({emp.deptName || 'عام'} - {emp.jobTitle || 'موظف'})
                  {emp.isActive === false ? ' [غير نشط حالياً]' : ''}
                </option>
              ))}
            </Select>
          )}
        </Field>

        {settlementPreview?.emp && (
          <dl className="grid grid-cols-2 gap-3 rounded-control bg-surface-muted p-3 text-[11px] sm:grid-cols-4">
            <InfoPair label="نظام الراتب">{settlementPreview.emp.salaryType === 'daily' ? 'يومية' : 'شهري'}</InfoPair>
            <InfoPair label="الأساسي / اليومية">
              <span dir="ltr" className="font-mono">
                {formatCurrency(settlementPreview.baseSalaryOrRate)} د.ل
              </span>
            </InfoPair>
            <InfoPair label="كود البصمة">
              {settlementPreview.emp.badgeNumber ? (
                <span dir="ltr" className="font-mono">
                  #{settlementPreview.emp.badgeNumber}
                </span>
              ) : (
                'بدون بصمة'
              )}
            </InfoPair>
            <InfoPair label="تاريخ التعيين">
              <span dir="ltr" className="font-mono">
                {settlementPreview.emp.hireDate || '-'}
              </span>
            </InfoPair>
          </dl>
        )}
      </section>

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Field label="تاريخ المخالصة / التصفية">
          {({ id }) => (
            <Input
              id={id}
              type="date"
              value={settlementDate}
              onChange={e => {
                const d = e.target.value;
                onDateChange(d);
                if (d) {
                  onEndDateChange(d);
                  if (!settlementStartDate) onStartDateChange(`${d.slice(0, 7)}-01`);
                }
              }}
              className="font-mono"
            />
          )}
        </Field>
        <Field label="سبب ترك العمل">
          {({ id }) => (
            <Select
              id={id}
              value={settlementReason}
              onChange={e => onReasonChange(e.target.value as SettlementReason)}
            >
              <option value="resignation">استقالة</option>
              <option value="termination">فصل / إنهاء خدمة</option>
              <option value="contract_end">انتهاء مدة العقد</option>
              <option value="mutual_agreement">تسوية ودية وتراضي</option>
              <option value="other">أخرى</option>
            </Select>
          )}
        </Field>
        <Field label="بداية فترة الاحتساب">
          {({ id }) => (
            <Input
              id={id}
              type="date"
              value={settlementStartDate}
              onChange={e => onStartDateChange(e.target.value)}
              className="font-mono"
            />
          )}
        </Field>
        <Field label="نهاية فترة الاحتساب">
          {({ id }) => (
            <Input
              id={id}
              type="date"
              value={settlementEndDate}
              onChange={e => onEndDateChange(e.target.value)}
              className="font-mono"
            />
          )}
        </Field>
        <Field label="تفاصيل أو بيان سبب إنهاء العمل (اختياري)" className="sm:col-span-2 lg:col-span-4">
          {({ id }) => (
            <MultilineInput
              id={id}
              placeholder="مثال: بناء على طلب الموظف لظروف خاصة / انتهاء المشروع المكلف به..."
              value={settlementReasonDetails}
              onChange={e => onReasonDetailsChange(e.target.value)}
            />
          )}
        </Field>
      </section>

      {settlementPreview && (
        <SettlementFinancialBreakdown
          settlementPreview={settlementPreview}
          settlementStartDate={settlementStartDate}
          settlementEndDate={settlementEndDate}
          settlementDate={settlementDate}
          settlementLeavePayout={settlementLeavePayout}
          settlementGratuity={settlementGratuity}
          settlementOtherDeductions={settlementOtherDeductions}
          onLeavePayoutChange={onLeavePayoutChange}
          onGratuityChange={onGratuityChange}
          onOtherDeductionsChange={onOtherDeductionsChange}
        />
      )}

      <section className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="طريقة الصرف">
          {({ id }) => (
            <Select id={id} value={settlementPaymentMethod} onChange={e => onPaymentMethodChange(e.target.value)}>
              <option value="نقداً">نقداً (خزينة)</option>
              <option value="تحويل مصرفي">تحويل مصرفي</option>
              <option value="صك مصدق">صك مصدق</option>
            </Select>
          )}
        </Field>
        <Field label="ملاحظات المخالصة">
          {({ id }) => (
            <MultilineInput
              id={id}
              placeholder="ملاحظات إضافية على المخالصة..."
              value={settlementNotes}
              onChange={e => onNotesChange(e.target.value)}
            />
          )}
        </Field>
      </section>

      <div className="space-y-1 rounded-control bg-info-soft p-3 text-[11px] text-info-ink">
        <div className="flex items-center gap-1.5 font-bold">
          <ShieldCheck className="h-4 w-4" aria-hidden />
          تأكيد النظام لعدم حدوث أي تضارب مع كشف المسير العام:
        </div>
        <p className="leading-relaxed">
          عند اعتماد هذه المخالصة، سيتم حفظ تصفية الموظف بمبلغ{' '}
          <strong>{formatCurrency(settlementPreview?.netPayable || 0)} د.ل</strong> وإلغاء تنشيطه مع إغلاق سلفياته لهذا
          الشهر. وفي كشف المسير الشهري العام، سيظهر الموظف كمرجع إحصائي مع إشارة <strong>(مُصفى بمخالصة)</strong> وصافي
          مستحق <strong>0.00 د.ل</strong> لمنع أي تكرار أو ازدواجية في الصرف المالي.
        </p>
      </div>
    </div>
  </Modal>
);
