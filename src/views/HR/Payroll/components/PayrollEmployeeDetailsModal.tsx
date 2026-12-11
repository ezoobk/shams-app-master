import React from 'react';
import { Printer } from 'lucide-react';
import type { HRPayrollItem, HRTransaction } from '../../../../types';
import { formatCurrency } from '../../../../utils/formatters';
import { Modal } from '../../../../components/ui/Modal';
import { Button } from '../../../../components/ui/Button';
import { Badge, type BadgeTone } from '../../../../components/ui/Badge';

export interface PayrollEmployeeDetailsModalProps {
  inspectingItem: HRPayrollItem | null;
  hasPrintPermission: boolean;
  getEmployeeTransactions: (empId: string) => HRTransaction[];
  onPrintPayslip: (item: HRPayrollItem) => void;
  onClose: () => void;
}

const TX_META: Record<HRTransaction['type'], { label: string; tone: BadgeTone }> = {
  advance: { label: 'سلفة', tone: 'danger' },
  deduction: { label: 'خصم جزائي', tone: 'warning' },
  bonus: { label: 'مكافأة', tone: 'success' },
  allowance: { label: 'بدل', tone: 'info' },
};

const InfoPair: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div>
    <dt className="text-ink-muted">{label}</dt>
    <dd className="mt-0.5 font-bold text-ink">{children}</dd>
  </div>
);

export const PayrollEmployeeDetailsModal: React.FC<PayrollEmployeeDetailsModalProps> = ({
  inspectingItem,
  hasPrintPermission,
  getEmployeeTransactions,
  onPrintPayslip,
  onClose,
}) => {
  if (!inspectingItem) return null;

  const empTrans = getEmployeeTransactions(inspectingItem.employeeId);
  const totalDelayDed =
    inspectingItem.delayDeduction ?? (inspectingItem.lateDeduction || 0) + (inspectingItem.earlyDeduction || 0);

  return (
    <Modal
      isOpen
      onClose={onClose}
      size="md"
      title={`كشف استحقاق: ${inspectingItem.employeeName}`}
      description={
        <>
          كود:{' '}
          {inspectingItem.badgeNumber ? (
            <span dir="ltr" className="font-mono">
              #{inspectingItem.badgeNumber}
            </span>
          ) : (
            'بدون بصمة'
          )}{' '}
          • {inspectingItem.jobTitle} • {inspectingItem.deptName}
        </>
      }
      footer={
        <>
          {hasPrintPermission && (
            <Button
              variant="secondary"
              icon={Printer}
              onClick={() => onPrintPayslip(inspectingItem)}
              title="طباعة ورقة قسيمة الراتب المنفصلة مع كشف الحضور لهذا الموظف"
              className="me-auto"
            >
              طباعة قسيمة الراتب وكشف الحضور
            </Button>
          )}
          <Button variant="ghost" onClick={onClose}>
            إغلاق
          </Button>
        </>
      }
    >
      <div className="space-y-4 text-xs">
        <dl className="grid grid-cols-2 gap-3 rounded-control bg-surface-muted p-3">
          <InfoPair label="نظام الراتب">{inspectingItem.salaryType === 'daily' ? 'يومية' : 'شهري'}</InfoPair>
          <InfoPair label="الأساسي / اليومية">
            <span dir="ltr" className="font-mono">
              {formatCurrency(inspectingItem.baseSalaryOrRate)} د.ل
            </span>
          </InfoPair>
          <InfoPair label="أيام الحضور الفعلية">
            <span dir="ltr" className="font-mono text-success-ink">
              {inspectingItem.actualWorkDays} / {inspectingItem.expectedDays}
            </span>
          </InfoPair>
          <InfoPair label="أيام الغياب">
            <span className="text-danger-ink">{inspectingItem.absentDays} يوم</span>
          </InfoPair>
        </dl>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          <div className="rounded-control bg-warning-soft p-3 text-warning-ink">
            <div className="font-bold">التأخير والخروج المبكر</div>
            <div className="mt-1 text-[11px]">
              تأخير: {inspectingItem.lateMinutes || 0} دقيقة
              {(inspectingItem.earlyMinutes || 0) > 0 && ` | خروج: ${inspectingItem.earlyMinutes} دقيقة`}
            </div>
            <div className="mt-1 font-bold text-danger-ink">
              خصم:{' '}
              <span dir="ltr" className="font-mono">
                -{formatCurrency(totalDelayDed)} د.ل
              </span>
            </div>
          </div>

          <div className="rounded-control bg-info-soft p-3 text-info-ink">
            <div className="font-bold">ساعات العمل الإضافي</div>
            <div className="mt-1 text-[11px]">إجمالي: {inspectingItem.overtimeHours || 0} ساعة</div>
            <div className="mt-1 font-bold">
              مستحق:{' '}
              <span dir="ltr" className="font-mono">
                +{formatCurrency(inspectingItem.overtimeAmount || 0)} د.ل
              </span>
            </div>
          </div>
        </div>

        <section className="space-y-2">
          <div className="flex items-center justify-between font-bold text-ink">
            <h4>حركات السلف والمكافآت المسجلة للموظف:</h4>
            <span className="text-[11px] font-normal text-ink-muted">الفترة النشطة</span>
          </div>
          {empTrans.length > 0 ? (
            <ul className="divide-y divide-border-subtle overflow-hidden rounded-control border border-border-subtle">
              {empTrans.map(t => {
                const meta = TX_META[t.type];
                const isMinus = t.type === 'advance' || t.type === 'deduction';
                return (
                  <li key={t.id} className="flex items-center justify-between gap-2 p-2.5">
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {meta && <Badge tone={meta.tone}>{meta.label}</Badge>}
                        <span className="font-medium text-ink">{t.reason || 'بدون بيان'}</span>
                      </div>
                      <div dir="ltr" className="mt-0.5 text-end font-mono text-[10px] text-ink-muted">
                        {t.date}
                      </div>
                    </div>
                    <span
                      dir="ltr"
                      className={`shrink-0 font-mono font-bold ${isMinus ? 'text-danger-ink' : 'text-success-ink'}`}
                    >
                      {isMinus ? '-' : '+'}
                      {formatCurrency(t.amount)} د.ل
                    </span>
                  </li>
                );
              })}
            </ul>
          ) : (
            <p className="rounded-control bg-surface-muted p-3 text-center text-ink-muted">
              لا توجد سلف أو مكافآت مسجلة في هذا الشهر
            </p>
          )}
        </section>

        <div className="space-y-1.5 rounded-control bg-brand-soft p-3.5 text-brand-ink">
          <div className="flex items-center justify-between gap-2 text-sm font-bold">
            <span>صافي المستحق النهائي للصرف:</span>
            <span dir="ltr" className="font-mono text-base font-black">
              {formatCurrency(inspectingItem.netSalary)} د.ل
            </span>
          </div>
          <p className="text-[11px] leading-relaxed">
            المعادلة: الراتب المستحق ({formatCurrency(inspectingItem.earnedSalary)}) + إضافي (
            {formatCurrency(inspectingItem.overtimeAmount)}) + مكافآت وبدلات (
            {formatCurrency((inspectingItem.bonuses || 0) + (inspectingItem.allowances || 0))}) - خصم التأخير (
            {formatCurrency(totalDelayDed)}) - سلف وخصومات (
            {formatCurrency((inspectingItem.advances || 0) + (inspectingItem.deductions || 0))})
          </p>
        </div>
      </div>
    </Modal>
  );
};
