import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { useI18n } from '../../context/I18nContext';
import { Modal } from './Modal';
import { Button } from './Button';

export interface ConfirmDialogProps {
  isOpen: boolean;
  title?: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  variant?: 'danger' | 'primary';
  onConfirm: () => void;
  onCancel: () => void;
}

/**
 * Accessible confirmation modal component.
 */
export const ConfirmDialog: React.FC<ConfirmDialogProps> = ({
  isOpen,
  title,
  message,
  confirmLabel,
  cancelLabel,
  variant = 'danger',
  onConfirm,
  onCancel,
}) => {
  const { t } = useI18n();

  return (
    <Modal
      isOpen={isOpen}
      onClose={onCancel}
      role="alertdialog"
      size="sm"
      title={
        <span className="flex items-center gap-3">
          <span
            className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
              variant === 'danger' ? 'bg-danger-soft text-danger-ink' : 'bg-brand-soft text-brand-primary'
            }`}
          >
            <AlertTriangle className="w-5 h-5" aria-hidden="true" />
          </span>
          {title ?? t('ui.confirmTitle')}
        </span>
      }
      footer={
        <>
          <Button variant="secondary" onClick={onCancel} data-autofocus>
            {cancelLabel ?? t('ui.cancelBtn')}
          </Button>
          <Button variant={variant === 'danger' ? 'danger' : 'primary'} onClick={onConfirm}>
            {confirmLabel ?? t('ui.confirmBtn')}
          </Button>
        </>
      }
    >
      <p className="text-sm text-ink-muted leading-relaxed whitespace-pre-line">{message}</p>
    </Modal>
  );
};
