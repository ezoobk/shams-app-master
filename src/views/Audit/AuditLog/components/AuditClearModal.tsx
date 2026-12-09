import React from 'react';
import { AlertCircle, Trash2 } from 'lucide-react';
import { Modal } from '../../../../components/ui/Modal';
import { Button } from '../../../../components/ui/Button';
import { Input } from '../../../../components/ui/Field';

export interface AuditClearModalProps {
  clearOption: '30' | '90' | 'all';
  clearConfirmText: string;
  onChangeOption: (option: '30' | '90' | 'all') => void;
  onChangeConfirmText: (val: string) => void;
  onConfirm: () => void;
  onClose: () => void;
}

const OPTIONS: Array<{ value: '30' | '90' | 'all'; label: string }> = [
  { value: '30', label: 'مسح السجلات الأقدم من 30 يوماً' },
  { value: '90', label: 'مسح السجلات الأقدم من 90 يوماً' },
  { value: 'all', label: 'مسح كافة السجلات بالكامل (تصفير)' },
];

export const AuditClearModal: React.FC<AuditClearModalProps> = ({
  clearOption,
  clearConfirmText,
  onChangeOption,
  onChangeConfirmText,
  onConfirm,
  onClose,
}) => (
  <Modal
    isOpen
    onClose={onClose}
    title="تنظيف سجل الحركات"
    description="تفريغ السجلات القديمة للحفاظ على كفاءة وسرعة قاعدة البيانات."
    size="sm"
    closeOnBackdrop={false}
    footer={
      <>
        <Button variant="ghost" onClick={onClose}>
          إلغاء
        </Button>
        <Button variant="danger" icon={Trash2} onClick={onConfirm}>
          تنفيذ المسح
        </Button>
      </>
    }
  >
    <div className="space-y-4">
      <fieldset className="space-y-2">
        <legend className="mb-2 text-sm font-semibold text-ink">حدد الخيار المطلوب:</legend>
        {OPTIONS.map((opt) => {
          const checked = clearOption === opt.value;
          const danger = opt.value === 'all';
          return (
            <label
              key={opt.value}
              className={`flex cursor-pointer items-center gap-3 rounded-control border p-3 text-sm font-bold transition-colors ${
                checked
                  ? danger
                    ? 'border-danger-ink bg-danger-soft text-danger-ink'
                    : 'border-brand-primary bg-brand-soft text-ink'
                  : danger
                    ? 'border-border-subtle text-danger-ink hover:bg-danger-soft'
                    : 'border-border-subtle text-ink hover:bg-surface-muted'
              }`}
            >
              <input
                type="radio"
                name="clear_option"
                checked={checked}
                onChange={() => onChangeOption(opt.value)}
                className="h-4 w-4 accent-brand-primary"
              />
              {opt.label}
            </label>
          );
        })}
      </fieldset>

      {clearOption === 'all' && (
        <div className="space-y-2 rounded-control bg-danger-soft p-3.5 text-xs text-danger-ink">
          <div className="flex items-center gap-1.5 font-bold">
            <AlertCircle className="h-4 w-4" aria-hidden /> تحذير: هذا الإجراء لا يمكن التراجع عنه!
          </div>
          <p id="audit-clear-confirm-hint">
            لتأكيد مسح كافة السجلات، يرجى كتابة كلمة <strong>تأكيد</strong> في الحقل أدناه:
          </p>
          <Input
            value={clearConfirmText}
            onChange={(e) => onChangeConfirmText(e.target.value)}
            placeholder="اكتب: تأكيد"
            aria-describedby="audit-clear-confirm-hint"
            className="text-center font-bold"
          />
        </div>
      )}
    </div>
  </Modal>
);
