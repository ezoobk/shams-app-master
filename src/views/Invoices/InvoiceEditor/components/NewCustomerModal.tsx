import React from 'react';
import { Phone, Save, UserPlus } from 'lucide-react';
import { Button } from '../../../../components/ui/Button';
import { Field, Input, Textarea } from '../../../../components/ui/Field';
import { Modal } from '../../../../components/ui/Modal';
import type { NewInvoiceCustomerForm } from '../types';

export interface NewCustomerModalProps {
  form: NewInvoiceCustomerForm;
  onChangeForm: (next: NewInvoiceCustomerForm) => void;
  onSubmit: (e?: React.FormEvent) => void;
  onClose: () => void;
}

export const NewCustomerModal: React.FC<NewCustomerModalProps> = ({ form, onChangeForm, onSubmit, onClose }) => {
  return (
    <Modal
      isOpen
      onClose={onClose}
      size="md"
      closeOnBackdrop={false}
      title={
        <span className="flex items-center gap-2">
          <UserPlus className="w-5 h-5 text-brand-primary" aria-hidden="true" />
          إضافة زبون جديد للسجل
        </span>
      }
      description="سيتم حفظ الزبون واختياره مباشرة لهذه الفاتورة"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button type="submit" form="invoice-new-customer-form" icon={Save}>
            حفظ واختيار العميل
          </Button>
        </>
      }
    >
      <form id="invoice-new-customer-form" onSubmit={onSubmit} className="space-y-4">
        <Field label="اسم العميل / الشركة" required>
          {({ id }) => (
            <Input
              id={id}
              type="text"
              required
              data-autofocus
              className="font-semibold"
              placeholder="اكتب اسم العميل..."
              value={form.name}
              onChange={(e) => onChangeForm({ ...form, name: e.target.value })}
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
                placeholder="09xxxxxxxx"
                value={form.phone}
                onChange={(e) => onChangeForm({ ...form, phone: e.target.value })}
              />
            </div>
          )}
        </Field>
        <Field label="ملاحظات / العنوان (اختياري)">
          {({ id }) => (
            <Textarea
              id={id}
              rows={2}
              className="resize-none"
              placeholder="العنوان، الفرع، أو أي ملاحظات هامة..."
              value={form.notes}
              onChange={(e) => onChangeForm({ ...form, notes: e.target.value })}
            />
          )}
        </Field>
      </form>
    </Modal>
  );
};
