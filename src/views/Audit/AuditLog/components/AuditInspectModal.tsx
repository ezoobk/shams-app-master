import React from 'react';
import { CheckCircle2, RotateCcw } from 'lucide-react';
import type { AuditLogEntry } from '../../../../context/AuditLogContext';
import { Modal } from '../../../../components/ui/Modal';
import { Button } from '../../../../components/ui/Button';
import { canRevertAuditLog, computeAuditStateDiff, formatAuditDateTime } from '../utils/auditLogHelpers';
import { AuditActionBadge } from './AuditActionBadge';
import { AuditEntity, AuditRef } from './AuditLogParts';

export interface AuditInspectModalProps {
  log: AuditLogEntry;
  isAdmin: boolean;
  onClose: () => void;
  onRevertClick: (log: AuditLogEntry) => void;
}

const Label: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span className="mb-1 block text-[11px] font-semibold text-ink-muted">{children}</span>
);

export const AuditInspectModal: React.FC<AuditInspectModalProps> = ({ log, isAdmin, onClose, onRevertClick }) => {
  const { date, time } = formatAuditDateTime(log.timestamp);
  const diffs =
    log.previousState !== undefined || log.nextState !== undefined
      ? computeAuditStateDiff(log.previousState, log.nextState)
      : [];
  const name = log.userDisplayName || log.userName;

  return (
    <Modal
      isOpen
      onClose={onClose}
      title="تفاصيل حركة النظام"
      size="md"
      footer={
        <div className="flex w-full items-center justify-between gap-2">
          <div>
            {!log.isReverted && isAdmin && canRevertAuditLog(log) && (
              <Button variant="soft" icon={RotateCcw} onClick={() => onRevertClick(log)}>
                التراجع عن هذه الحركة
              </Button>
            )}
          </div>
          <Button variant="secondary" onClick={onClose}>
            إغلاق
          </Button>
        </div>
      }
    >
      <div className="space-y-4 text-sm">
        {log.isReverted && (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-control bg-success-soft p-3 text-xs">
            <div className="flex items-center gap-2 font-bold text-success-ink">
              <CheckCircle2 className="h-4 w-4" aria-hidden />
              تم التراجع عن هذه الحركة وإلغاء أثرها في النظام
            </div>
            <div className="text-ink-muted">
              بواسطة: <span className="font-bold text-ink">{log.revertedBy || '--'}</span>
              {log.revertedAt && (
                <span dir="ltr" className="ms-1 font-mono tabular-nums">
                  ({formatAuditDateTime(log.revertedAt).date})
                </span>
              )}
            </div>
          </div>
        )}

        <dl className="grid grid-cols-2 gap-4 rounded-control bg-surface-muted p-4">
          <div>
            <dt>
              <Label>نوع العملية</Label>
            </dt>
            <dd>
              <AuditActionBadge action={log.actionType} />
            </dd>
          </div>
          <div>
            <dt>
              <Label>القسم / الكيان</Label>
            </dt>
            <dd>
              <AuditEntity log={log} />
            </dd>
          </div>
          <div>
            <dt>
              <Label>التاريخ والوقت</Label>
            </dt>
            <dd className="font-mono text-xs font-bold tabular-nums text-ink">
              <span dir="ltr">{date}</span> - <span className="whitespace-nowrap">{time}</span>
            </dd>
          </div>
          <div>
            <dt>
              <Label>الرقم المرجعي</Label>
            </dt>
            <dd>
              <AuditRef log={log} />
            </dd>
          </div>
        </dl>

        <div className="rounded-control bg-surface-muted p-4">
          <Label>المستخدم المنفذ</Label>
          <div className="flex items-center gap-3">
            <span
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-primary text-sm font-black text-white"
              aria-hidden
            >
              {(name || 'U').charAt(0)}
            </span>
            <div className="min-w-0">
              <div className="truncate text-sm font-bold text-ink">{name}</div>
              <div className="text-xs text-ink-muted">
                {log.userName && (
                  <span dir="ltr" className="font-mono">
                    @{log.userName}
                  </span>
                )}{' '}
                ({log.userRole === 'admin' ? 'مدير نظام' : 'مستخدم'})
              </div>
            </div>
          </div>
        </div>

        <div>
          <Label>بيان الحركة</Label>
          <div className="rounded-control border border-border-subtle p-3 text-sm font-bold text-ink">{log.title}</div>
        </div>

        {log.details && (
          <div>
            <Label>التفاصيل الكاملة</Label>
            <div className="whitespace-pre-wrap rounded-control border border-border-subtle p-3 text-xs leading-relaxed text-ink">
              {log.details}
            </div>
          </div>
        )}

        {diffs.length > 0 && (
          <div>
            <Label>مقارنة القيم (قبل / بعد)</Label>
            <div className="overflow-x-auto rounded-control border border-border-subtle text-xs">
              <table className="w-full text-start">
                <thead className="bg-surface-muted text-ink-muted">
                  <tr>
                    <th scope="col" className="p-2 text-start font-semibold">
                      الحقل
                    </th>
                    <th scope="col" className="p-2 text-start font-semibold">
                      قبل
                    </th>
                    <th scope="col" className="p-2 text-start font-semibold">
                      بعد
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border-subtle">
                  {diffs.slice(0, 12).map((d) => (
                    <tr key={d.field}>
                      <td className="p-2 font-mono font-bold text-ink">{d.field}</td>
                      <td className="break-all p-2 font-mono text-danger-ink">{d.before}</td>
                      <td className="break-all p-2 font-mono text-success-ink">{d.after}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};
