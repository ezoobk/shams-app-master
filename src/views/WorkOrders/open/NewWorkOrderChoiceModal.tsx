import React from 'react';
import { ClipboardList, FileText } from 'lucide-react';
import { Modal } from '../../../components/ui/Modal';

export interface NewWorkOrderChoiceModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Null when estimates are not in the plan or the user may not open them. */
  onFromEstimate: (() => void) | null;
  onOpenOrder: () => void;
}

const choiceClass =
  'w-full text-right flex items-start gap-3 p-4 rounded-card border border-border-subtle bg-surface-card hover:border-brand-primary hover:bg-brand-soft transition-colors disabled:opacity-50 disabled:cursor-not-allowed disabled:hover:bg-surface-card disabled:hover:border-border-subtle';

/** «أمر تصنيع جديد»: from an estimate (as before) or an open work order with no estimate or template. */
export const NewWorkOrderChoiceModal: React.FC<NewWorkOrderChoiceModalProps> = ({ isOpen, onClose, onFromEstimate, onOpenOrder }) => (
  <Modal isOpen={isOpen} onClose={onClose} title="أمر جديد" description="اختر طريقة إنشاء الأمر" size="md">
    <div className="space-y-3">
      <button type="button" className={choiceClass} onClick={onOpenOrder}>
        <ClipboardList className="w-6 h-6 text-brand-primary shrink-0 mt-0.5" aria-hidden="true" />
        <span>
          <span className="block font-bold text-ink">أمر عمل مفتوح</span>
          <span className="block text-sm text-ink-muted mt-1">
            لعميل وموقع، تُضاف إليه بنود التكلفة أثناء العمل (مواد، عمالة، نقل)، مع نسبة الزيادة والمكسب والعربون والدفعات، ثم
            يُغلق بفاتورة نهائية.
          </span>
        </span>
      </button>
      <button type="button" className={choiceClass} onClick={onFromEstimate ?? undefined} disabled={!onFromEstimate}>
        <FileText className="w-6 h-6 text-brand-primary shrink-0 mt-0.5" aria-hidden="true" />
        <span>
          <span className="block font-bold text-ink">من تقدير</span>
          <span className="block text-sm text-ink-muted mt-1">
            {onFromEstimate
              ? 'اختر منتجاً من التقديرات وحوّله إلى أمر تصنيع.'
              : 'التقديرات غير متاحة في باقتك أو صلاحياتك.'}
          </span>
        </span>
      </button>
    </div>
  </Modal>
);
