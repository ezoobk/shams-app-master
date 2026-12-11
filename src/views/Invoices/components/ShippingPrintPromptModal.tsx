import React from 'react';
import { Printer, Image as ImageIcon, FileText } from 'lucide-react';
import type { ShippingOrder } from '../types';
import { Modal } from '../../../components/ui/Modal';
import { Button } from '../../../components/ui/Button';

export interface ShippingPrintPromptModalProps {
  shippingPrintPrompt: ShippingOrder | null;
  onClose: () => void;
  setPrintData: (val: { type: string; data: unknown; excludeAttachments?: boolean } | null) => void;
}

export const ShippingPrintPromptModal: React.FC<ShippingPrintPromptModalProps> = ({
  shippingPrintPrompt,
  onClose,
  setPrintData,
}) => {
  if (!shippingPrintPrompt) return null;

  const attachmentsCount = shippingPrintPrompt.attachments?.length || 0;

  return (
    <Modal
      isOpen
      onClose={onClose}
      size="sm"
      title={
        <span className="flex items-center gap-2">
          <Printer className="w-5 h-5 text-brand-ink" aria-hidden="true" />
          خيارات طباعة أمر النقل
        </span>
      }
      footer={
        <Button variant="ghost" onClick={onClose}>
          إلغاء
        </Button>
      }
    >
      <div className="space-y-4">
        <div className="flex items-start gap-3 bg-info-soft text-info-ink p-3.5 rounded-control">
          <ImageIcon className="w-5 h-5 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="text-sm leading-relaxed">
            <p className="text-ink">
              يحتوي أمر النقل <bdi className="font-mono font-bold">{shippingPrintPrompt.id}</bdi> على{' '}
              <span className="font-bold">{attachmentsCount}</span>{' '}
              {attachmentsCount === 1 ? 'صورة مرفقة' : 'صور مرفقة'}.
            </p>
            <p className="mt-1.5 text-ink-muted text-xs">
              هل ترغب في طباعة الصور والمرفقات مع أمر النقل أو طباعة أمر النقل فقط؟
            </p>
          </div>
        </div>

        <div className="grid gap-2.5">
          <Button
            data-autofocus
            fullWidth
            size="lg"
            icon={ImageIcon}
            onClick={() => {
              setPrintData({ type: 'SHIPPING_ORDER', data: shippingPrintPrompt });
              onClose();
            }}
          >
            <span className="flex-1 text-start">طباعة أمر النقل مع الصور المرفقة</span>
            <span className="text-xs opacity-80">+{attachmentsCount}</span>
          </Button>
          <Button
            variant="secondary"
            fullWidth
            size="lg"
            icon={FileText}
            onClick={() => {
              setPrintData({ type: 'SHIPPING_ORDER', data: shippingPrintPrompt, excludeAttachments: true });
              onClose();
            }}
          >
            <span className="flex-1 text-start">طباعة أمر النقل فقط (بدون صور)</span>
          </Button>
          <p className="text-xs text-ink-muted px-1">الطباعة بدون صور تشمل النسخ الأساسية فقط.</p>
        </div>
      </div>
    </Modal>
  );
};
