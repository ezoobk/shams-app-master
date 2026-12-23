import React, { useEffect, useState } from 'react';
import { Modal } from '../../../components/ui/Modal';
import { Button } from '../../../components/ui/Button';
import {
  OPEN_ORDER_PRESENTATIONS,
  OPEN_ORDER_PRESENTATION_LABELS,
  type OpenOrderPresentation,
} from '../../../config/openWorkOrder';

export interface PresentationChoiceModalProps {
  isOpen: boolean;
  title: string;
  description?: string;
  confirmLabel: string;
  busy?: boolean;
  onClose: () => void;
  onConfirm: (presentation: OpenOrderPresentation) => void;
}

/** Asked at print / PDF time and when closing: how the customer sees the contractor's percentage. */
export const PresentationChoiceModal: React.FC<PresentationChoiceModalProps> = ({
  isOpen,
  title,
  description,
  confirmLabel,
  busy = false,
  onClose,
  onConfirm,
}) => {
  const [choice, setChoice] = useState<OpenOrderPresentation>('cost_plus_markup');
  useEffect(() => {
    if (isOpen) setChoice('cost_plus_markup');
  }, [isOpen]);

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title={title}
      description={description}
      size="md"
      footer={
        <>
          <Button variant="secondary" onClick={onClose} disabled={busy}>
            إلغاء
          </Button>
          <Button onClick={() => onConfirm(choice)} loading={busy}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      <fieldset className="space-y-2">
        <legend className="text-sm font-semibold text-ink mb-2">طريقة عرض الأسعار للعميل</legend>
        {OPEN_ORDER_PRESENTATIONS.map((p) => (
          <label
            key={p}
            className={`flex items-start gap-3 p-3 rounded-control border cursor-pointer ${
              choice === p ? 'border-brand-primary bg-brand-soft' : 'border-border-subtle'
            }`}
          >
            <input
              type="radio"
              name="open-order-presentation"
              className="mt-1"
              checked={choice === p}
              onChange={() => setChoice(p)}
            />
            <span>
              <span className="block font-semibold text-ink">{OPEN_ORDER_PRESENTATION_LABELS[p].title}</span>
              <span className="block text-xs text-ink-muted mt-0.5">{OPEN_ORDER_PRESENTATION_LABELS[p].hint}</span>
            </span>
          </label>
        ))}
      </fieldset>
    </Modal>
  );
};
