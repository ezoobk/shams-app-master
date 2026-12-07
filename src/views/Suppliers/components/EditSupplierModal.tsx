import React from 'react';
import { Building2, Save, X } from 'lucide-react';
import type { Supplier } from '../../../types';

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
}) => {
  if (!editingSupplier) return null;

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90dvh] overflow-y-auto flex flex-col animate-in fade-in zoom-in-95 duration-200">
        <div className="p-4 border-b border-slate-200 flex justify-between items-center bg-slate-50 shrink-0">
          <h3 className="font-bold text-slate-800 text-lg flex items-center gap-2">
            <Building2 className="w-5 h-5 text-blue-600" />
            تعديل بيانات المورد
          </h3>
          <button
            onClick={() => setEditingSupplier(null)}
            className="p-1.5 hover:bg-slate-200 rounded-lg transition-colors text-slate-500 hover:text-slate-800"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-6 space-y-4 text-start overflow-y-auto">
          <div>
            <label className="block text-sm font-bold text-slate-700 mb-1">اسم المورد / الشركة *</label>
            <input
              type="text"
              value={editingSupplier.name || ''}
              onChange={(e) => setEditingSupplier({ ...editingSupplier, name: e.target.value })}
              className="w-full p-2.5 border border-slate-300 rounded-lg outline-none focus:border-blue-500 text-sm font-bold text-start"
            />
          </div>
          <div>
            <label className="block text-sm font-bold text-slate-700 mb-1">رقم الهاتف</label>
            <input
              type="text"
              value={editingSupplier.phone || ''}
              onChange={(e) => setEditingSupplier({ ...editingSupplier, phone: e.target.value })}
              className="w-full p-2.5 border border-slate-300 rounded-lg outline-none focus:border-blue-500 text-sm font-mono text-start"
            />
          </div>
          <div>
            <label className="block text-sm font-bold text-slate-700 mb-1">العنوان / المدينة</label>
            <input
              type="text"
              value={editingSupplier.address || ''}
              onChange={(e) => setEditingSupplier({ ...editingSupplier, address: e.target.value })}
              className="w-full p-2.5 border border-slate-300 rounded-lg outline-none focus:border-blue-500 text-sm text-start"
            />
          </div>
          <div>
            <label className="block text-sm font-bold text-slate-700 mb-1">رصيد افتتاحي (مستحق للمورد سابقاً)</label>
            <input
              type="number"
              step="0.001"
              value={editingSupplier.openingBalance ?? 0}
              onChange={(e) => setEditingSupplier({ ...editingSupplier, openingBalance: Number(e.target.value) || 0 })}
              className="w-full p-2.5 border border-slate-300 rounded-lg outline-none focus:border-blue-500 text-sm text-start font-mono"
              dir="ltr"
            />
          </div>
          <div>
            <label className="block text-sm font-bold text-slate-700 mb-1">ملاحظات</label>
            <textarea
              rows={3}
              value={editingSupplier.notes || ''}
              onChange={(e) => setEditingSupplier({ ...editingSupplier, notes: e.target.value })}
              className="w-full p-2.5 border border-slate-300 rounded-lg outline-none focus:border-blue-500 text-sm resize-none text-start"
            />
          </div>
        </div>

        <div className="p-4 border-t border-slate-200 bg-slate-50 flex gap-2 justify-end shrink-0">
          <button
            onClick={() => setEditingSupplier(null)}
            className="px-4 py-2 min-h-[38px] rounded-lg font-bold text-slate-600 bg-white border border-slate-300 hover:bg-slate-100 transition-colors text-sm"
          >
            إلغاء
          </button>
          <button
            onClick={onSave}
            className="px-6 py-2 min-h-[38px] rounded-lg font-bold text-white bg-blue-600 hover:bg-blue-700 shadow-sm flex items-center gap-2 text-sm transition-colors"
          >
            <Save className="w-4 h-4" />
            حفظ التعديلات
          </button>
        </div>
      </div>
    </div>
  );
};
