import React from 'react';
import { Save } from 'lucide-react';
import type { Supplier } from '../../../types';
import { Modal } from '../../../components/ui/Modal';
import { Button } from '../../../components/ui/Button';
import { Field, Input, Textarea } from '../../../components/ui/Field';

interface EditSupplierModalProps {
  editingSupplier: Supplier | null;
  setEditingSupplier: React.Dispatch<React.SetStateAction<Supplier | null>>;
  onSave: () => void;
}

/** Modal dialog for editing an existing supplier's contact details and notes. */
export const EditSupplierModal: React.FC<EditSupplierModalProps> = ({
  editingSupplier,
  setEditingSupplier,
  onSave,
}) => (
  <Modal
    isOpen={Boolean(editingSupplier)}
    onClose={() => setEditingSupplier(null)}
    title="تعديل بيانات المورد"
    closeOnBackdrop={false}
    footer={
      <>
        <Button variant="secondary" onClick={() => setEditingSupplier(null)}>
          إلغاء
        </Button>
        <Button icon={Save} onClick={onSave}>
          حفظ التعديلات
        </Button>
      </>
    }
  >
    {editingSupplier && (
      <div className="space-y-4">
        <Field label="اسم المورد / الشركة" required>
          {({ id }) => (
            <Input
              id={id}
              type="text"
              value={editingSupplier.name || ''}
              onChange={(e) => setEditingSupplier({ ...editingSupplier, name: e.target.value })}
            />
          )}
        </Field>
        <Field label="رقم الهاتف">
          {({ id }) => (
            <Input
              id={id}
              type="tel"
              dir="ltr"
              className="text-start font-mono"
              value={editingSupplier.phone || ''}
              onChange={(e) => setEditingSupplier({ ...editingSupplier, phone: e.target.value })}
            />
          )}
        </Field>
        <Field label="العنوان / المدينة">
          {({ id }) => (
            <Input
              id={id}
              type="text"
              value={editingSupplier.address || ''}
              onChange={(e) => setEditingSupplier({ ...editingSupplier, address: e.target.value })}
            />
          )}
        </Field>
        <Field label="رصيد افتتاحي (مستحق للمورد سابقاً)">
          {({ id }) => (
            <Input
              id={id}
              type="number"
              step="0.001"
              dir="ltr"
              className="text-start font-mono"
              value={editingSupplier.openingBalance ?? 0}
              onChange={(e) => setEditingSupplier({ ...editingSupplier, openingBalance: Number(e.target.value) || 0 })}
            />
          )}
        </Field>
        <Field label="ملاحظات">
          {({ id }) => (
            <Textarea
              id={id}
              className="resize-none"
              value={editingSupplier.notes || ''}
              onChange={(e) => setEditingSupplier({ ...editingSupplier, notes: e.target.value })}
            />
          )}
        </Field>
      </div>
    )}
  </Modal>
);
