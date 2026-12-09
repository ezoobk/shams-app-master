import React from 'react';
import { Printer, Image as ImageIcon, FileText } from 'lucide-react';
import type { WorkOrderPrintPromptData } from '../types';
import { Modal } from '../../../components/ui/Modal';
import { Button } from '../../../components/ui/Button';

interface WorkOrderPrintPromptModalProps {
  promptData: WorkOrderPrintPromptData | null;
  onClose: () => void;
  onPrintWithAttachments: () => void;
  onPrintWithoutAttachments: () => void;
}

export const WorkOrderPrintPromptModal: React.FC<WorkOrderPrintPromptModalProps> = ({
  promptData,
  onClose,
  onPrintWithAttachments,
  onPrintWithoutAttachments,
}) => {
  if (!promptData) return null;
  const count = promptData.attachments.length;

  return (
    <Modal
      isOpen
      onClose={onClose}
      size="sm"
      title={
        <span className="flex items-center gap-2">
          <Printer className="w-5 h-5 text-brand-ink" aria-hidden="true" />
          خيارات طباعة أمر التصنيع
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
              يحتوي أمر التصنيع <bdi className="font-mono font-bold">{promptData.wo.id}</bdi> على{' '}
              <span className="font-bold">{count}</span> {count === 1 ? 'صورة مرفقة' : 'صور مرفقة'}.
            </p>
            <p className="mt-1.5 text-ink-muted text-xs">
              هل ترغب في طباعة الصور والمرفقات مع أمر التصنيع أو طباعة أمر التصنيع فقط؟
            </p>
          </div>
        </div>

        <div className="grid gap-2.5">
          <Button data-autofocus fullWidth size="lg" icon={ImageIcon} onClick={onPrintWithAttachments}>
            <span className="flex-1 text-start">طباعة أمر التصنيع مع الصور المرفقة</span>
            <span className="text-xs opacity-80">+{count}</span>
          </Button>
          <Button variant="secondary" fullWidth size="lg" icon={FileText} onClick={onPrintWithoutAttachments}>
            <span className="flex-1 text-start">طباعة أمر التصنيع فقط (بدون صور)</span>
          </Button>
          <p className="text-xs text-ink-muted px-1">الطباعة بدون صور تشمل بيانات التصنيع والمواد فقط.</p>
        </div>
      </div>
    </Modal>
  );
};
