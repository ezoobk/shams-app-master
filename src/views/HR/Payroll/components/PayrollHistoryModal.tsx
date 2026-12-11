import React from 'react';
import { FolderOpen, History, Trash2 } from 'lucide-react';
import type { HRPayrollRecord } from '../../../../types';
import { formatCurrency } from '../../../../utils/formatters';
import { formatMonthArabic } from '../utils/payrollCalculations';
import { useConfirm } from '../../../../context/ConfirmContext';
import { Modal } from '../../../../components/ui/Modal';
import { Button, IconButton } from '../../../../components/ui/Button';
import { EmptyState } from '../../../../components/ui/EmptyState';

export interface PayrollHistoryModalProps {
  payrollRecords: HRPayrollRecord[];
  hasDeletePermission: boolean;
  onSelectMonth: (month: string) => void;
  onDeleteRecord: (month: string) => Promise<unknown>;
  onClose: () => void;
}

export const PayrollHistoryModal: React.FC<PayrollHistoryModalProps> = ({
  payrollRecords,
  hasDeletePermission,
  onSelectMonth,
  onDeleteRecord,
  onClose,
}) => {
  const confirm = useConfirm();
  return (
    <Modal
      isOpen
      onClose={onClose}
      size="lg"
      title={
        <span className="flex items-center gap-2">
          <History className="h-5 w-5 text-brand-primary" aria-hidden />
          سجل مسيرات الرواتب المعتمدة
        </span>
      }
    >
      {payrollRecords.length === 0 ? (
        <EmptyState icon={History} title="لم يتم اعتماد أي مسير رواتب سابق حتى الآن." />
      ) : (
        <ul className="space-y-2.5">
          {payrollRecords.map(rec => (
            <li
              key={rec.id}
              className="flex flex-col justify-between gap-3 rounded-control border border-border-subtle bg-surface-muted p-3.5 sm:flex-row sm:items-center"
            >
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-2 text-base font-bold text-ink">
                  {formatMonthArabic(rec.month)}
                  <span dir="ltr" className="font-mono text-xs tabular-nums text-ink-muted">
                    ({rec.month})
                  </span>
                </div>
                <div className="mt-1 text-xs text-ink-muted">
                  معتمد بتاريخ: {new Date(rec.approvedAt || rec.generatedAt).toLocaleDateString('ar-LY')}
                  <span className="tabular-nums"> • {rec.data?.length || 0} موظف</span>
                  {rec.approvedBy && <span> • بواسطة: {rec.approvedBy}</span>}
                </div>
                {rec.notes && (
                  <div className="mt-1.5 rounded-control bg-surface-card px-2 py-1.5 text-xs italic text-ink">
                    &quot;{rec.notes}&quot;
                  </div>
                )}
              </div>

              <div className="flex shrink-0 items-center justify-between gap-2 border-t border-border-subtle pt-2 sm:justify-end sm:border-t-0 sm:pt-0">
                <span dir="ltr" className="font-mono text-sm font-black tabular-nums text-brand-ink">
                  {formatCurrency(rec.totalNet)} د.ل
                </span>
                <div className="flex items-center gap-1">
                  <Button
                    size="sm"
                    icon={FolderOpen}
                    onClick={() => {
                      onSelectMonth(rec.month);
                      onClose();
                    }}
                  >
                    فتح الشهر
                  </Button>
                  {hasDeletePermission && (
                    <IconButton
                      icon={Trash2}
                      size="sm"
                      label={`حذف سجل اعتماد ${formatMonthArabic(rec.month)}`}
                      className="text-danger-ink hover:bg-danger-soft hover:text-danger-ink"
                      onClick={async () => {
                        const ok = await confirm({
                          title: 'حذف سجل اعتماد المسير',
                          message: `هل أنت متأكد من حذف سجل اعتماد شهر (${rec.month})؟`,
                          confirmLabel: 'حذف',
                          variant: 'danger',
                        });
                        if (!ok) return;
                        await onDeleteRecord(rec.month);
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
