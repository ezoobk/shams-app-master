import React, { useState } from 'react';
import { Modal } from '../../../../components/ui/Modal';
import { Button } from '../../../../components/ui/Button';
import { Field, Input } from '../../../../components/ui/Field';

export interface SaveAsTemplateModalProps {
  defaultName: string;
  /** Says when a name is already used by another template. */
  isNameTaken: (name: string) => boolean;
  /** Without its own section list, only what was filled is kept. */
  keepsOnlyFilled: boolean;
  onSave: (name: string) => void;
  onClose: () => void;
}

/** Asks for the name of a new work template made from the open estimate. */
export const SaveAsTemplateModal: React.FC<SaveAsTemplateModalProps> = ({
  defaultName,
  isNameTaken,
  keepsOnlyFilled,
  onSave,
  onClose,
}) => {
  const [name, setName] = useState(defaultName);
  const trimmed = name.trim();
  const taken = trimmed !== '' && isNameTaken(trimmed);
  const canSave = trimmed !== '' && !taken;

  return (
    <Modal
      isOpen
      onClose={onClose}
      size="md"
      title="حفظ هذا التقدير كقالب"
      description={
        keepsOnlyFilled
          ? 'يُنشأ قالب بالأقسام والبنود التي عبّأتها في هذا التقدير، ومادة كل بند وكميته كقيم افتراضية.'
          : 'يُنشأ قالب بأقسام هذا التقدير وترتيبها وبنوده، ومادة كل بند معبّأ وكميته كقيم افتراضية.'
      }
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button disabled={!canSave} onClick={() => onSave(trimmed)}>
            إنشاء القالب
          </Button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (canSave) onSave(trimmed);
        }}
      >
        <Field label="اسم القالب" error={taken ? 'يوجد قالب بهذا الاسم.' : undefined}>
          {({ id, describedBy, invalid }) => (
            <Input
              id={id}
              aria-describedby={describedBy}
              invalid={invalid}
              autoFocus
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          )}
        </Field>
      </form>
      <p className="mt-3 text-xs text-ink-muted">التقدير نفسه لا يتغير. يمكنك تعديل القالب لاحقاً من «قوالب الأعمال».</p>
    </Modal>
  );
};
