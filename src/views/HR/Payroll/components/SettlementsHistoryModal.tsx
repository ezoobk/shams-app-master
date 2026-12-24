import React from 'react';
import { FileCheck, Printer, Trash2 } from 'lucide-react';
import type { HREndOfServiceSettlement } from '../../../../types';
import { formatCurrency } from '../../../../utils/formatters';
import { useConfirm } from '../../../../context/ConfirmContext';
import { Modal } from '../../../../components/ui/Modal';
import { Button, IconButton } from '../../../../components/ui/Button';
import { Badge } from '../../../../components/ui/Badge';
import { EmptyState } from '../../../../components/ui/EmptyState';

export interface SettlementsHistoryModalProps {
  settlements: HREndOfServiceSettlement[];
  hasDeletePermission: boolean;
  onPrintSettlement: (settlement: HREndOfServiceSettlement) => void;
  onDeleteSettlement: (id: string) => Promise<unknown>;
  onClose: () => void;
}

const REASON_LABEL: Record<string, string> = {
  resignation: 'استقالة',
  termination: 'فصل / إنهاء خدمة',
  contract_end: 'انتهاء عقد',
  mutual_agreement: 'تسوية ودية',
};

export const SettlementsHistoryModal: React.FC<SettlementsHistoryModalProps> = ({
  settlements,
  hasDeletePermission,
  onPrintSettlement,
  onDeleteSettlement,
  onClose,
}) => {
  const confirm = useConfirm();
  return (
    <Modal
      isOpen
      onClose={onClose}
      size="xl"
      title={
        <span className="flex items-center gap-2">
          <FileCheck className="h-5 w-5 text-warning-ink" aria-hidden />
          سجل مخالصات نهاية الخدمة وإبراء الذمة
        </span>
      }
    >
      {settlements.length === 0 ? (
        <EmptyState icon={FileCheck} title="لا توجد أي مخالصات نهاية خدمة مسجلة حتى الآن." />
      ) : (
        <ul className="space-y-2.5 text-xs">
          {settlements.map(s => (
            <li
              key={s.id}
              className="flex flex-col justify-between gap-3 rounded-control border border-border-subtle bg-surface-muted p-3.5 sm:flex-row sm:items-center"
            >
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-black text-ink">{s.employeeName}</span>
                  <Badge tone="neutral">
                    <span dir="ltr" className="font-mono tabular-nums">
                      #{s.badgeNumber || s.employeeId}
                    </span>
                  </Badge>
                  <Badge tone="warning">{REASON_LABEL[s.reason] || s.reasonDetails || s.reason}</Badge>
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink-muted">
                  <span>
                    تاريخ المخالصة:{' '}
                    <strong dir="ltr" className="font-mono tabular-nums text-ink">
                      {s.settlementDate}
                    </strong>
                  </span>
                  <span>
                    عن شهر:{' '}
                    <strong dir="ltr" className="font-mono tabular-nums text-ink">
                      {s.month}
                    </strong>
                  </span>
                  <span>
                    أيام العمل: <strong className="tabular-nums text-success-ink">{s.actualWorkDays}</strong>
                  </span>
                  {s.approvedBy && <span>بواسطة: {s.approvedBy}</span>}
                </div>
                {s.notes && (
                  <div className="break-words rounded-control bg-surface-card px-2 py-1.5 text-[11px] italic text-ink whitespace-pre-line">
                    &quot;{s.notes}&quot;
                  </div>
                )}
              </div>

              <div className="flex shrink-0 items-center justify-between gap-2 border-t border-border-subtle pt-2 sm:justify-end sm:border-t-0 sm:pt-0">
                <span dir="ltr" className="font-mono text-sm font-black tabular-nums text-warning-ink sm:text-base">
                  {formatCurrency(s.netPayable)} د.ل
                </span>
                <div className="flex items-center gap-1">
                  <Button
                    variant="secondary"
                    size="sm"
                    icon={Printer}
                    onClick={() => onPrintSettlement(s)}
                    title="طباعة وثيقة المخالصة الرسمية وإبراء الذمة"
                  >
                    طباعة المخالصة
                  </Button>
                  {hasDeletePermission && (
                    <IconButton
                      icon={Trash2}
                      size="sm"
                      label={`حذف مخالصة ${s.employeeName} وإلغاء التسوية`}
                      className="text-danger-ink hover:bg-danger-soft hover:text-danger-ink"
                      onClick={async () => {
                        const ok = await confirm({
                          title: 'حذف مخالصة نهاية الخدمة',
                          message: `هل أنت متأكد من حذف مخالصة الموظف (${s.employeeName})؟\nسيتم إعادة تنشيط الموظف وإعادة فتح حركاته المالية المعلقة.`,
                          confirmLabel: 'حذف المخالصة',
                          variant: 'danger',
                        });
                        if (!ok) return;
                        await onDeleteSettlement(s.id);
                      }}
                    />
                  )}
                </div>
              </div>
            </li>
          ))}
        </ul>
      )}
    </Modal>
  );
};
