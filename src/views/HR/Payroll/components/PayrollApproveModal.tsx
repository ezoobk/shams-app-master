import React from 'react';
import { Check, ShieldCheck } from 'lucide-react';
import { formatCurrency } from '../../../../utils/formatters';
import { formatMonthArabic } from '../utils/payrollCalculations';
import type { PayrollTotals } from '../types';
import { Modal } from '../../../../components/ui/Modal';
import { Button } from '../../../../components/ui/Button';
import { Field, Input, Select, Textarea } from '../../../../components/ui/Field';

export interface PayrollApproveModalProps {
  selectedMonth: string;
  startDate: string;
  endDate: string;
  livePayrollItemsCount: number;
  totals: PayrollTotals;
  approvalNotes: string;
  payoutDate: string;
  paymentMethod: string;
  currentUserDisplayName?: string;
  onApprovalNotesChange: (notes: string) => void;
  onPayoutDateChange: (date: string) => void;
  onPaymentMethodChange: (method: string) => void;
  onClose: () => void;
  onConfirm: () => void;
}

const SummaryRow: React.FC<{ label: string; value: string; className?: string }> = ({
  label,
  value,
  className = 'text-ink',
}) => (
  <div className={`flex items-center justify-between gap-3 ${className}`}>
    <dt>{label}</dt>
    <dd dir="ltr" className="font-mono font-bold tabular-nums">
      {value} د.ل
    </dd>
  </div>
);

export const PayrollApproveModal: React.FC<PayrollApproveModalProps> = ({
  selectedMonth,
  startDate,
  endDate,
  livePayrollItemsCount,
  totals,
  approvalNotes,
  payoutDate,
  paymentMethod,
  currentUserDisplayName,
  onApprovalNotesChange,
  onPayoutDateChange,
  onPaymentMethodChange,
  onClose,
  onConfirm,
}) => (
  <Modal
    isOpen
    onClose={onClose}
    closeOnBackdrop={false}
    size="md"
    title={
      <span className="flex items-center gap-2">
        <ShieldCheck className="h-5 w-5 text-success-ink" aria-hidden />
        اعتماد مسير الرواتب - {formatMonthArabic(selectedMonth)}
      </span>
    }
    footer={
      <>
        <Button variant="ghost" onClick={onClose}>
          إلغاء
        </Button>
        <Button icon={Check} onClick={onConfirm}>
          تأكيد الاعتماد والحفظ الرسمي
        </Button>
      </>
    }
  >
    <div className="space-y-4">
      <div className="space-y-1 rounded-control bg-info-soft p-3 text-info-ink">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-bold">
          <span>الفترة المعتمدة لاحتساب المسير:</span>
          <span>
            <span dir="ltr" className="font-mono">
              {startDate}
            </span>{' '}
            إلى{' '}
            <span dir="ltr" className="font-mono">
              {endDate}
            </span>
          </span>
        </div>
        <div className="text-[11px]">سيتم حفظ واعتماد مسير رواتب لعدد ({livePayrollItemsCount}) موظف مسجل.</div>
      </div>

      <dl className="space-y-2 rounded-control border border-border-subtle bg-surface-muted p-3.5 text-xs">
        <SummaryRow label="إجمالي الرواتب الأساسية / المقررة:" value={formatCurrency(totals.totalBase)} />
        <SummaryRow
          label="إجمالي مستحقات ساعات الإضافي (+):"
          value={`+${formatCurrency(totals.totalOvertime)}`}
          className="text-info-ink"
        />
        <SummaryRow
          label="إجمالي المكافآت والبدلات المضافة (+):"
          value={`+${formatCurrency(totals.totalAdditions)}`}
          className="text-success-ink"
        />
        <SummaryRow
          label="إجمالي خصومات التأخير والخروج (-):"
          value={`-${formatCurrency(totals.totalDelayDeductions)}`}
          className="text-warning-ink"
        />
        <SummaryRow
          label="إجمالي السلفيات والخصومات الجزائية (-):"
          value={`-${formatCurrency(totals.totalAdvAndDed)}`}
          className="text-danger-ink"
        />
        <div className="flex items-center justify-between gap-3 border-t border-border-strong pt-2 text-sm font-black text-ink">
          <dt>صافي المبلغ المطلوب للصرف:</dt>
          <dd dir="ltr" className="font-mono text-lg tabular-nums text-brand-ink">
            {formatCurrency(totals.totalNet)} د.ل
          </dd>
        </div>
      </dl>

      <Field label="ملاحظات وبيان الاعتماد">
        {({ id, describedBy }) => (
          <Textarea
            id={id}
            aria-describedby={describedBy}
            rows={2}
            placeholder="مثال: تم اعتماد رواتب شهر نوفمبر شاملة مكافأة مشروع الصيانة وخصم السلفيات المتبقية..."
            value={approvalNotes}
            onChange={e => onApprovalNotesChange(e.target.value)}
          />
        )}
      </Field>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <Field label="تاريخ الصرف المقترح">
          {({ id }) => (
            <Input
              id={id}
              type="date"
              value={payoutDate}
              onChange={e => onPayoutDateChange(e.target.value)}
              className="font-mono"
            />
          )}
        </Field>
        <Field label="طريقة الصرف">
          {({ id }) => (
            <Select id={id} value={paymentMethod} onChange={e => onPaymentMethodChange(e.target.value)}>
              <option value="نقداً">نقداً (خزينة)</option>
              <option value="تحويل مصرفي">تحويل مصرفي</option>
              <option value="صك مصرفي">صك مصرفي</option>
              <option value="مختلط">مختلط</option>
            </Select>
          )}
        </Field>
      </div>

      <p className="text-xs text-ink-muted">
        المسؤول عن الاعتماد: <span className="font-bold text-ink">{currentUserDisplayName || 'المسؤول الحالي'}</span>
      </p>
    </div>
  </Modal>
);
