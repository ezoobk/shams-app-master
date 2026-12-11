import React from 'react';
import { Database } from 'lucide-react';
import { Modal } from '../../../components/ui/Modal';
import { Button } from '../../../components/ui/Button';
import { Field, Input } from '../../../components/ui/Field';
import type { LegacyLetterFormState } from '../types';

interface LegacyLetterImportModalProps {
  isOpen: boolean;
  isSaving: boolean;
  legacyForm: LegacyLetterFormState;
  setLegacyForm: React.Dispatch<React.SetStateAction<LegacyLetterFormState>>;
  legacyAutoId: boolean;
  setLegacyAutoId: React.Dispatch<React.SetStateAction<boolean>>;
  onClose: () => void;
  onSave: () => void;
}

/** Modal dialog for registering historical/external letters into the outbound registry. */
export const LegacyLetterImportModal: React.FC<LegacyLetterImportModalProps> = ({
  isOpen,
  isSaving,
  legacyForm,
  setLegacyForm,
  legacyAutoId,
  setLegacyAutoId,
  onClose,
  onSave,
}) => {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="md"
      title={
        <span className="flex items-center gap-2">
          <Database className="w-5 h-5 text-brand-ink" aria-hidden="true" />
          إدراج سجل خارجي
        </span>
      }
      footer={
        <>
          <Button variant="secondary" disabled={isSaving} onClick={onClose}>
            إلغاء
          </Button>
          <Button loading={isSaving} onClick={onSave}>
            إدراج السجل
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="space-y-1.5">
          <div className="flex items-center justify-between gap-2">
            <label htmlFor="legacy-letter-id" className="text-sm font-medium text-ink">
              الرقم الإشاري
            </label>
            <label className="flex cursor-pointer select-none items-center gap-2 text-xs font-bold text-ink-muted">
              <input
                type="checkbox"
                role="switch"
                aria-checked={legacyAutoId}
                checked={legacyAutoId}
                onChange={() => setLegacyAutoId(!legacyAutoId)}
                className="h-4 w-4 accent-brand-primary"
              />
              ترقيم تلقائي
            </label>
          </div>
          <Input
            id="legacy-letter-id"
            type="text"
            dir={legacyAutoId ? undefined : 'ltr'}
            className={legacyAutoId ? 'text-ink-muted' : 'font-mono text-end'}
            value={legacyAutoId ? 'سيتم توليد الرقم تلقائياً' : legacyForm.id}
            onChange={(e) => setLegacyForm((prev) => ({ ...prev, id: e.target.value }))}
            placeholder="مثال: MSG-2023-001"
            disabled={legacyAutoId}
          />
        </div>
        <Field label="التاريخ">
          {({ id }) => (
            <Input
              id={id}
              type="date"
              value={legacyForm.date}
              onChange={(e) => setLegacyForm((prev) => ({ ...prev, date: e.target.value }))}
            />
          )}
        </Field>
        <Field label="إلى السادة (الجهة / الزبون)">
          {({ id }) => (
            <Input
              id={id}
              type="text"
              value={legacyForm.customerName}
              onChange={(e) => setLegacyForm((prev) => ({ ...prev, customerName: e.target.value }))}
              placeholder="اسم الجهة الموجه إليها الرسالة"
            />
          )}
        </Field>
        <Field label="الموضوع">
          {({ id }) => (
            <Input
              id={id}
              type="text"
              value={legacyForm.subject}
              onChange={(e) => setLegacyForm((prev) => ({ ...prev, subject: e.target.value }))}
              placeholder="موضوع الرسالة"
            />
          )}
        </Field>
      </div>
    </Modal>
  );
};
