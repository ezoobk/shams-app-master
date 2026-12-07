import React, { useState } from 'react';
import { Save, X } from 'lucide-react';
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

  const inputClass = 'w-full p-2.5 border border-slate-300 rounded-lg outline-none focus:border-blue-500 text-start';

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4" dir="rtl">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-lg max-h-[92dvh] overflow-y-auto flex flex-col">
        <div className="p-4 border-b border-slate-200 flex justify-between items-center bg-slate-50 shrink-0">
          <h3 className="font-bold text-slate-800 text-lg">{account ? 'تعديل حساب عام' : 'حساب عام جديد'}</h3>
          <button onClick={onClose} className="p-1.5 hover:bg-slate-200 rounded-lg transition-colors" aria-label="إغلاق">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-4 sm:p-6 space-y-4">
          <div>
            <label className="block text-sm font-bold text-slate-700 mb-1">اسم الحساب *</label>
            <input type="text" autoFocus value={name} onChange={(e) => setName(e.target.value)} className={inputClass} maxLength={200} />
          </div>
          <div>
            <label className="block text-sm font-bold text-slate-700 mb-1">نوع الحساب</label>
            <select value={kind} onChange={(e) => setKind(e.target.value as GeneralAccountKind)} className={inputClass}>
              {KINDS.map((k) => (
                <option key={k} value={k}>{GENERAL_ACCOUNT_KIND_LABELS_AR[k]}</option>
              ))}
            </select>
            <p className="text-xs text-slate-500 mt-1">{KIND_HINTS_AR[kind]}</p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-1">الرصيد الافتتاحي</label>
              <input
                type="number"
                step="0.001"
                value={openingBalance}
                onChange={(e) => setOpeningBalance(e.target.value)}
                className={`${inputClass} font-mono`}
                dir="ltr"
                placeholder="0"
              />
              <p className="text-[11px] text-slate-500 mt-1">موجب = مدين (مصروف أو سلفة لم تُسترد)، سالب = دائن.</p>
            </div>
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-1">رقم الهاتف</label>
              <input type="text" value={phone} onChange={(e) => setPhone(e.target.value)} className={`${inputClass} font-mono`} dir="ltr" maxLength={40} />
            </div>
          </div>
          <div>
            <label className="block text-sm font-bold text-slate-700 mb-1">ملاحظات</label>
            <input type="text" value={notes} onChange={(e) => setNotes(e.target.value)} className={inputClass} maxLength={500} />
          </div>
        </div>
        <div className="p-4 border-t border-slate-200 bg-slate-50 flex justify-end gap-2 shrink-0">
          <button onClick={onClose} className="px-4 py-2 min-h-[40px] rounded-lg font-bold text-slate-600 bg-white border border-slate-300 hover:bg-slate-100">
            إلغاء
          </button>
          <button
            onClick={() => void submit()}
            disabled={saving}
            className="px-6 py-2 min-h-[40px] rounded-lg font-bold text-white bg-blue-600 hover:bg-blue-700 shadow flex items-center gap-2 disabled:opacity-60"
          >
            <Save className="w-4 h-4" /> {saving ? 'جارٍ الحفظ…' : 'حفظ'}
          </button>
        </div>
      </div>
    </div>
  );
};
