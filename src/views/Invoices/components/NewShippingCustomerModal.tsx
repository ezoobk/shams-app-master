import React from 'react';
import { Phone, UserPlus, Save } from 'lucide-react';
import type { NewShippingCustomerForm } from '../types';
import { Modal } from '../../../components/ui/Modal';
import { Button } from '../../../components/ui/Button';
import { Field, Input } from '../../../components/ui/Field';

export interface NewShippingCustomerModalProps {
  isOpen: boolean;
  onClose: () => void;
  form: NewShippingCustomerForm;
  setForm: React.Dispatch<React.SetStateAction<NewShippingCustomerForm>>;
  onSave: (e?: React.FormEvent) => Promise<void>;
}

export const NewShippingCustomerModal: React.FC<NewShippingCustomerModalProps> = ({
  isOpen,
  onClose,
  form,
  setForm,
  onSave,
}) => {
  if (!isOpen) return null;

  return (
    <Modal
      isOpen
      onClose={onClose}
      size="md"
      closeOnBackdrop={false}
      title={
        <span className="flex items-center gap-2">
          <UserPlus className="w-5 h-5 text-brand-ink" aria-hidden="true" />
          إضافة زبون جديد للسجل
        </span>
      }
      description="حفظ الزبون في قاعدة البيانات وتحديده لأمر النقل"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button type="submit" form="shipping-new-customer-form" icon={Save}>
            حفظ وتحديد الزبون
          </Button>
        </>
      }
    >
      <form id="shipping-new-customer-form" onSubmit={onSave} className="space-y-4">
        <Field label="اسم العميل / الشركة" required>
          {({ id }) => (
            <Input
              id={id}
              type="text"
              required
              data-autofocus
              className="font-semibold"
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="مثال: شركة النور للمقاولات"
            />
          )}
        </Field>
        <Field label="رقم الهاتف (اختياري)">
          {({ id }) => (
            <div className="relative">
              <Phone
                className="w-4 h-4 text-ink-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <Input
                id={id}
                type="tel"
                dir="ltr"
                className="pl-9 tabular-nums"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="0910000000"
              />
            </div>
          )}
        </Field>
        <Field label="ملاحظات أو العنوان (اختياري)">
          {({ id }) => (
            <Input
              id={id}
              type="text"
              value={form.notes}
              onChange={(e) => setForm({ ...form, notes: e.target.value })}
              placeholder="مثال: طرابلس - السراج"
            />
          )}
        </Field>
      </form>
    </Modal>
  );
};
