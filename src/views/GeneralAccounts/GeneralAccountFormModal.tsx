import React, { useState } from 'react';
import { Save } from 'lucide-react';
import { Modal } from '../../components/ui/Modal';
import { Button } from '../../components/ui/Button';
import { Field, Input, MultilineInput, Select } from '../../components/ui/Field';
import { useToast } from '../../context/ToastContext';
import { findDuplicateParty } from '../../config/partyNames';
import { GENERAL_ACCOUNT_KIND_LABELS_AR, type GeneralAccountKind } from '../../config/payments';
import { createGeneralAccount, updateGeneralAccount, type GeneralAccount } from '../../api/paymentsApi';

const KINDS = Object.keys(GENERAL_ACCOUNT_KIND_LABELS_AR) as GeneralAccountKind[];

const KIND_HINTS_AR: Record<GeneralAccountKind, string> = {
  expense: 'مثل: الإيجار، الكهرباء، الوقود، الصيانة',
  revenue: 'مثل: بيع خردة، إيرادات متنوعة',
  advance: 'مثل: سلفة موظف، عهدة مندوب، جاري الشريك',
  other: 'أي حساب لا يندرج تحت الأنواع السابقة',
};

export interface GeneralAccountFormModalProps {
  /** Existing account to edit; omit to create a new one. */
  account?: GeneralAccount | null;
  accounts: GeneralAccount[];
  onClose: () => void;
  onSaved: (account: GeneralAccount) => void;
}

/** Add or edit a general account (name, type, opening balance, contact and notes). */
export const GeneralAccountFormModal: React.FC<GeneralAccountFormModalProps> = ({ account, accounts, onClose, onSaved }) => {
  const toast = useToast();
  const [name, setName] = useState(account?.name ?? '');
  const [kind, setKind] = useState<GeneralAccountKind>(account?.kind ?? 'expense');
  const [openingBalance, setOpeningBalance] = useState(account ? String(account.openingBalance) : '');
  const [phone, setPhone] = useState(account?.phone ?? '');
  const [notes, setNotes] = useState(account?.notes ?? '');
  const [saving, setSaving] = useState(false);

  const submit = async () => {
    const trimmed = name.trim();
    if (!trimmed) return toast.warning('أدخل اسم الحساب');
    const duplicate = findDuplicateParty(trimmed, accounts, account?.id);
    if (duplicate) return toast.error(`يوجد حساب بنفس الاسم أو اسم مطابق: «${duplicate.name}».`);
    const payload = {
      name: trimmed,
      kind,
      phone: phone.trim() || null,
      notes: notes.trim() || null,
      openingBalance: Number(openingBalance) || 0,
    };
    setSaving(true);
    const res = account ? await updateGeneralAccount(account.id, payload) : await createGeneralAccount(payload);
    setSaving(false);
    if (!res.success || !res.data) {
      toast.error(res.error || 'تعذر حفظ الحساب');
      return;
    }
    toast.success(account ? 'تم تحديث الحساب' : `تم إنشاء الحساب ${res.data.id}`);
    onSaved(res.data);
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={account ? 'تعديل حساب عام' : 'حساب عام جديد'}
      closeOnBackdrop={false}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button icon={Save} loading={saving} onClick={() => void submit()}>
            {saving ? 'جارٍ الحفظ…' : 'حفظ'}
          </Button>
        </>
      }
    >
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <Field label="اسم الحساب" required>
          {({ id }) => <Input id={id} type="text" data-autofocus value={name} onChange={(e) => setName(e.target.value)} maxLength={200} />}
        </Field>
        <Field label="نوع الحساب" hint={KIND_HINTS_AR[kind]}>
          {({ id, describedBy }) => (
            <Select id={id} aria-describedby={describedBy} value={kind} onChange={(e) => setKind(e.target.value as GeneralAccountKind)}>
              {KINDS.map((k) => (
                <option key={k} value={k}>
                  {GENERAL_ACCOUNT_KIND_LABELS_AR[k]}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <Field label="الرصيد الافتتاحي" hint="موجب = مدين (مصروف أو سلفة لم تُسترد)، سالب = دائن.">
            {({ id, describedBy }) => (
              <Input
                id={id}
                aria-describedby={describedBy}
                type="number"
                step="0.001"
                value={openingBalance}
                onChange={(e) => setOpeningBalance(e.target.value)}
                className="text-start font-mono"
                dir="ltr"
                placeholder="0"
              />
            )}
          </Field>
          <Field label="رقم الهاتف">
            {({ id }) => (
              <Input id={id} type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} className="text-start font-mono" dir="ltr" maxLength={40} />
            )}
          </Field>
        </div>
        <Field label="ملاحظات">
          {({ id }) => <MultilineInput id={id} value={notes} onChange={(e) => setNotes(e.target.value)} maxLength={500} />}
        </Field>
        <button type="submit" hidden aria-hidden="true" tabIndex={-1} />
      </form>
    </Modal>
  );
};
