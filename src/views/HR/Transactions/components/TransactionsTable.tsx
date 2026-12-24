import React from 'react';
import { Edit2, Lock, Trash2 } from 'lucide-react';
import type { HRTransaction } from '../../../../types';
import { formatCurrency } from '../../../../utils/formatters';
import { getTransactionTypeMeta, lockedTitle } from '../utils/transactionsHelpers';
import { Card } from '../../../../components/ui/Card';
import { Badge } from '../../../../components/ui/Badge';
import { IconButton } from '../../../../components/ui/Button';
import { TransactionLockBadge } from './TransactionLockBadge';

interface TransactionsTableProps {
  transactions: HRTransaction[];
  isMonthLockedFn: (monthStr?: string) => boolean;
  canEdit: boolean;
  canDelete: boolean;
  onEdit: (t: HRTransaction) => void;
  onDelete: (t: HRTransaction) => void;
}

/** Desktop 9-column HR transactions table with closed-month locking indicators and edit/delete actions. */
export const TransactionsTable: React.FC<TransactionsTableProps> = ({
  transactions,
  isMonthLockedFn,
  canEdit,
  canDelete,
  onEdit,
  onDelete,
}) => (
  <Card flush className="overflow-hidden">
    <div className="w-full overflow-x-auto">
      <table className="w-full text-start text-sm">
        <thead className="border-b border-border-subtle bg-surface-muted text-xs font-bold text-ink-muted">
          <tr>
            <th className="w-12 p-3 text-center">#</th>
            <th className="p-3 text-start">الموظف</th>
            <th className="p-3 text-center">النوع</th>
            <th className="p-3 text-center">المبلغ</th>
            <th className="p-3 text-center">تاريخ الحركة</th>
            <th className="p-3 text-center">شهر الاستحقاق في الراتب</th>
            <th className="p-3 text-start">السبب / البيان</th>
            <th className="p-3 text-center">حالة المسير</th>
            <th className="w-24 p-3 text-center">الإجراءات</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border-subtle">
          {transactions.map((t, idx) => {
            const tMonth = t.month || (t.date ? t.date.slice(0, 7) : '');
            const isLocked = isMonthLockedFn(tMonth) || t.status === 'settled';
            const typeMeta = getTransactionTypeMeta(t.type);

            return (
              <tr key={t.id} className="transition-colors hover:bg-surface-muted/60">
                <td className="p-3 text-center font-mono text-xs tabular-nums text-ink-muted">{idx + 1}</td>
                <td className="p-3 font-bold text-ink">{t.employeeName || 'موظف'}</td>
                <td className="p-3 text-center">
                  <Badge tone={typeMeta.tone}>{typeMeta.label}</Badge>
                </td>
                <td className="whitespace-nowrap p-3 text-center font-mono text-base font-bold tabular-nums text-ink">
                  {formatCurrency(t.amount)} د.ل
                </td>
                <td className="p-3 text-center font-mono text-xs tabular-nums text-ink-muted">{t.date}</td>
                <td className="p-3 text-center font-mono text-xs font-bold tabular-nums text-ink">{tMonth || '-'}</td>
                <td className="p-3 text-xs text-ink whitespace-pre-line">{t.reason || '-'}</td>
                <td className="p-3 text-center">
                  <TransactionLockBadge locked={isLocked} />
                </td>
                <td className="p-3 text-center">
                  <div className="flex items-center justify-center gap-1">
                    {isLocked ? (
                      <span
                        className="flex h-8 w-8 items-center justify-center text-ink-muted"
                        title={lockedTitle(tMonth)}
                        aria-label={lockedTitle(tMonth)}
                        role="img"
                      >
                        <Lock className="h-4 w-4" aria-hidden />
                      </span>
                    ) : (
                      <>
                        {canEdit && (
                          <IconButton
                            icon={Edit2}
                            size="sm"
                            label={`تعديل حركة ${t.employeeName || 'موظف'}`}
                            onClick={() => onEdit(t)}
                          />
                        )}
                        {canDelete && (
                          <IconButton
                            icon={Trash2}
                            size="sm"
                            label={`حذف حركة ${t.employeeName || 'موظف'}`}
                            className="text-danger-ink hover:bg-danger-soft hover:text-danger-ink"
                            onClick={() => onDelete(t)}
                          />
                        )}
                      </>
                    )}
                  </div>
                </td>
              </tr>
            );
          })}

          {transactions.length === 0 && (
            <tr>
              <td colSpan={9} className="p-8 text-center text-sm text-ink-muted">
                لا توجد حركات مالية مسجلة لهذا الشهر أو البحث.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  </Card>
);
