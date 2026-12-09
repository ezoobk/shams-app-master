import React from 'react';
import { AlertCircle, CheckCircle2, RotateCcw } from 'lucide-react';
import type { AuditLogEntry } from '../../../../context/AuditLogContext';
import { Modal } from '../../../../components/ui/Modal';
import { Button } from '../../../../components/ui/Button';
import type { AuditRevertFeedback } from '../types';
import { formatAuditDateTime } from '../utils/auditLogHelpers';

export interface AuditRevertModalProps {
  revertingLog: AuditLogEntry;
  isReverting: boolean;
  revertFeedback: AuditRevertFeedback | null;
  onConfirm: () => void;
  onCancel: () => void;
}

const REVERT_EFFECT: Partial<Record<string, string>> = {
  create: 'سيتم إلغاء وحذف السجل المضاف من قاعدة البيانات وإعادة النظام لحالته السابقة.',
  edit: 'سيتم التراجع عن التعديل واسترجاع القيم والبيانات السابقة المحفوظة.',
  delete: 'سيتم استرجاع السجل المحذوف وإعادة إدراجه في النظام.',
  status_change: 'سيتم إرجاع الحالة إلى ما كانت عليه قبل التغيير.',
};

const Row: React.FC<{ label: string; children: React.ReactNode }> = ({ label, children }) => (
  <div className="flex justify-between gap-3">
    <dt className="shrink-0 font-semibold text-ink-muted">{label}:</dt>
    <dd className="min-w-0 text-end font-bold text-ink">{children}</dd>
  </div>
);

export const AuditRevertModal: React.FC<AuditRevertModalProps> = ({
  revertingLog,
  isReverting,
  revertFeedback,
  onConfirm,
  onCancel,
}) => {
  const { date, time } = formatAuditDateTime(revertingLog.timestamp);
  const close = () => {
    if (!isReverting) onCancel();
  };

  return (
    <Modal
      isOpen
      onClose={close}
      title="تأكيد التراجع عن الحركة"
      size="sm"
      role="alertdialog"
      closeOnBackdrop={!isReverting}
      footer={
        <>
          <Button variant="ghost" onClick={onCancel} disabled={isReverting}>
            إلغاء
          </Button>
          <Button icon={RotateCcw} onClick={onConfirm} loading={isReverting}>
            {isReverting ? 'جارٍ التراجع...' : 'تأكيد التراجع'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {revertFeedback && (
          <div
            role="status"
            className={`flex items-start gap-2 rounded-control p-3 text-xs font-bold ${
              revertFeedback.type === 'success' ? 'bg-success-soft text-success-ink' : 'bg-danger-soft text-danger-ink'
            }`}
          >
            {revertFeedback.type === 'success' ? (
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            ) : (
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            )}
            <div>{revertFeedback.message}</div>
          </div>
        )}

        <div className="space-y-1.5 rounded-control bg-warning-soft p-3.5">
          <div className="flex items-center gap-2 text-sm font-bold text-warning-ink">
            <AlertCircle className="h-4 w-4 shrink-0" aria-hidden />
            هل أنت متأكد من رغبتك في التراجع عن هذا الإجراء؟
          </div>
          {REVERT_EFFECT[revertingLog.actionType] && (
            <p className="text-xs leading-relaxed text-warning-ink">{REVERT_EFFECT[revertingLog.actionType]}</p>
          )}
        </div>

        <dl className="space-y-2 rounded-control bg-surface-muted p-3.5 text-xs">
          <Row label="بيان الحركة">
            <span className="line-clamp-1">{revertingLog.title}</span>
          </Row>
          <Row label="القسم / الكيان">{revertingLog.entityType}</Row>
          {revertingLog.entityId && (
            <Row label="الرقم المرجعي">
              <span dir="ltr" className="font-mono tabular-nums text-brand-ink">
                {revertingLog.entityId}
              </span>
            </Row>
          )}
          <Row label="المنفذ الأصلي">{revertingLog.userDisplayName || revertingLog.userName}</Row>
          <Row label="تاريخ الحركة">
            <span className="font-mono font-medium tabular-nums">
              <span dir="ltr">{date}</span> <span className="whitespace-nowrap">{time}</span>
            </span>
          </Row>
        </dl>
      </div>
    </Modal>
  );
};
