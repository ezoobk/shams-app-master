import React from 'react';
import { Phone, Save, UserPlus, X } from 'lucide-react';
import type { NewInvoiceCustomerForm } from '../types';

export interface NewCustomerModalProps {
  form: NewInvoiceCustomerForm;
  onChangeForm: (next: NewInvoiceCustomerForm) => void;
  onSubmit: (e?: React.FormEvent) => void;
  onClose: () => void;
}

export const NewCustomerModal: React.FC<NewCustomerModalProps> = ({
  form,
  onChangeForm,
  onSubmit,
  onClose,
}) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-xs animate-in fade-in">
      <div className="bg-white rounded-2xl shadow-2xl border border-slate-200 max-w-md w-full p-6 text-start" dir="rtl">
        <div className="flex justify-between items-center border-b border-slate-200 pb-3 mb-4">
          <div className="flex items-center gap-2">
            <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center font-bold">
              <UserPlus className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-800">إضافة زبون جديد للسجل</h3>
              <div className="text-xs text-slate-500">سيتم حفظ الزبون واختياره مباشرة لهذه الفاتورة</div>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600 p-1.5 rounded-lg hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={onSubmit} className="space-y-4">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">اسم العميل / الشركة *</label>
            <input
              type="text"
              required
              autoFocus
              className="w-full p-2.5 border border-slate-300 rounded-lg outline-none focus:border-blue-500 font-bold text-slate-800 text-sm"
              placeholder="اكتب اسم العميل..."
              value={form.name}
              onChange={(e) => onChangeForm({ ...form, name: e.target.value })}
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">رقم الهاتف (اختياري)</label>
            <div className="relative">
              <Phone className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                className="w-full p-2.5 ps-9 border border-slate-300 rounded-lg outline-none focus:border-blue-500 font-mono text-slate-800 text-sm text-end tabular-nums"
                dir="ltr"
                placeholder="09xxxxxxxx"
                value={form.phone}
                onChange={(e) => onChangeForm({ ...form, phone: e.target.value })}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">ملاحظات / العنوان (اختياري)</label>
            <textarea
              rows={2}
              className="w-full p-2.5 border border-slate-300 rounded-lg outline-none focus:border-blue-500 text-slate-700 text-sm resize-none"
              placeholder="العنوان، الفرع، أو أي ملاحظات هامة..."
              value={form.notes}
              onChange={(e) => onChangeForm({ ...form, notes: e.target.value })}
            />
          </div>

          <div className="flex gap-2.5 pt-3 border-t border-slate-200">
            <button
              type="submit"
              className="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-bold py-2.5 px-4 rounded-xl shadow-md transition-colors flex items-center justify-center gap-2 text-sm"
            >
              <Save className="w-4 h-4" />
              <span>حفظ واختيار العميل</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold rounded-xl text-sm transition-colors"
            >
              إلغاء
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
