import React from 'react';
import { Edit2, Lock, ReceiptText, Trash2 } from 'lucide-react';
import type { HRTransaction } from '../../../../types';
import { formatCurrency } from '../../../../utils/formatters';
import { getTransactionTypeMeta, lockedTitle } from '../utils/transactionsHelpers';
import { Card } from '../../../../components/ui/Card';
import { Badge } from '../../../../components/ui/Badge';
import { Button } from '../../../../components/ui/Button';
import { EmptyState } from '../../../../components/ui/EmptyState';
import { TransactionLockBadge } from './TransactionLockBadge';

interface TransactionsCardsGridProps {
  transactions: HRTransaction[];
  isMonthLockedFn: (monthStr?: string) => boolean;
  canEdit: boolean;
  canDelete: boolean;
  onEdit: (t: HRTransaction) => void;
  onDelete: (t: HRTransaction) => void;
}

/** Cards view carrying every HR transaction column, badge, lock rule, and action. */
export const TransactionsCardsGrid: React.FC<TransactionsCardsGridProps> = ({
  transactions,
  isMonthLockedFn,
  canEdit,
  canDelete,
  onEdit,
  onDelete,
}) => {
  if (transactions.length === 0) {
    return (
      <EmptyState
        icon={ReceiptText}
        title="لا توجد حركات"
        description="لا توجد حركات مالية مسجلة لهذا الشهر أو البحث."
      />
    );
  }

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
      {transactions.map((t, idx) => {
        const tMonth = t.month || (t.date ? t.date.slice(0, 7) : '');
        const isLocked = isMonthLockedFn(tMonth) || t.status === 'settled';
        const typeMeta = getTransactionTypeMeta(t.type);

        return (
          <Card as="article" key={t.id} className="flex flex-col justify-between gap-3">
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-mono text-[11px] font-bold tabular-nums text-ink-muted">#{idx + 1}</span>
                    <h4 className="break-words text-sm font-bold text-ink sm:text-base">{t.employeeName || 'موظف'}</h4>
                  </div>
                  <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                    <Badge tone={typeMeta.tone}>{typeMeta.label}</Badge>
                    <TransactionLockBadge locked={isLocked} />
                  </div>
                </div>
                <div className="shrink-0 whitespace-nowrap font-mono text-base font-bold tabular-nums text-ink sm:text-lg">
                  {formatCurrency(t.amount)} د.ل
                </div>
              </div>

              <dl className="grid grid-cols-2 gap-2 rounded-control bg-surface-muted p-2.5 text-xs">
                <div>
                  <dt className="text-[10px] text-ink-muted">تاريخ الحركة</dt>
                  <dd className="mt-0.5 font-mono font-bold tabular-nums text-ink">{t.date || '-'}</dd>
                </div>
                <div>
                  <dt className="text-[10px] text-ink-muted">شهر الاستحقاق</dt>
                  <dd className="mt-0.5 font-mono font-bold tabular-nums text-ink">{tMonth || '-'}</dd>
                </div>
                <div className="col-span-2 border-t border-border-subtle pt-2">
                  <dt className="text-[10px] text-ink-muted">السبب / البيان</dt>
                  <dd className="mt-0.5 break-words text-ink whitespace-pre-line">{t.reason || '-'}</dd>
                </div>
              </dl>
            </div>

            <div className="flex items-center justify-end gap-2 border-t border-border-subtle pt-3">
              {isLocked ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-ink-muted" title={lockedTitle(tMonth)}>
                  <Lock className="h-3.5 w-3.5" aria-hidden />
                  سجل مقفل
                </span>
              ) : (
                <>
                  {canEdit && (
                    <Button size="sm" variant="secondary" icon={Edit2} onClick={() => onEdit(t)}>
                      تعديل
                    </Button>
                  )}
                  {canDelete && (
                    <Button
                      size="sm"
                      variant="ghost"
                      icon={Trash2}
                      className="text-danger-ink hover:bg-danger-soft hover:text-danger-ink"
                      onClick={() => onDelete(t)}
                    >
                      حذف
                    </Button>
                  )}
                </>
              )}
            </div>
          </Card>
        );
      })}
    </div>
  );
};
