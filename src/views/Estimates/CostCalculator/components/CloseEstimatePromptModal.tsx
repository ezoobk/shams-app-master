import React from 'react';
import { Plus, Save } from 'lucide-react';
import { Button } from '../../../../components/ui/Button';
import { Modal } from '../../../../components/ui/Modal';

export interface CloseEstimatePromptModalProps {
  isWorkOrderContext: boolean;
  onSaveAndClose: (asNew: boolean) => void;
  onDiscardAndClose: () => void;
  onCancel: () => void;
}

export const CloseEstimatePromptModal: React.FC<CloseEstimatePromptModalProps> = ({
  isWorkOrderContext,
  onSaveAndClose,
  onDiscardAndClose,
  onCancel,
}) => {
  return (
    <Modal
      isOpen
      onClose={onCancel}
      size="sm"
      role="alertdialog"
      title={isWorkOrderContext ? 'إغلاق مواد أمر التصنيع' : 'إغلاق التقدير'}
      description={
        isWorkOrderContext
          ? 'لديك تعديلات على مواد أمر التصنيع، ماذا تريد أن تفعل قبل الإغلاق؟'
          : 'لديك تقدير مفتوح، ماذا تريد أن تفعل قبل الإغلاق؟'
      }
    >
      <div className="flex flex-col gap-2">
        <Button size="lg" fullWidth icon={Save} onClick={() => onSaveAndClose(false)}>
          {isWorkOrderContext ? 'حفظ التعديلات والإغلاق' : 'حفظ التقدير والإغلاق'}
        </Button>
        {!isWorkOrderContext && (
          <Button size="lg" fullWidth variant="secondary" icon={Plus} onClick={() => onSaveAndClose(true)}>
            حفظ كجديد والإغلاق
          </Button>
        )}
        <Button size="lg" fullWidth variant="danger" onClick={onDiscardAndClose}>
          إغلاق دون حفظ التغييرات
        </Button>
        <Button size="lg" fullWidth variant="ghost" onClick={onCancel} className="mt-1">
          {isWorkOrderContext ? 'إلغاء والعودة للمواد' : 'إلغاء والعودة للتقدير'}
        </Button>
      </div>
    </Modal>
  );
};
