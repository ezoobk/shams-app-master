import React from 'react';
import { Calendar, Building2, FileText } from 'lucide-react';
import type { Supplier } from '../../../types';

export interface PurchaseInvoiceGeneralFormProps {
  invoiceDate: string;
  setInvoiceDate: (val: string) => void;
  selectedSupplierId: string;
  onSupplierSelect: (id: string) => void;
  supplierName: string;
  setSupplierName: (val: string) => void;
  supplierInvoiceNumber: string;
  setSupplierInvoiceNumber: (val: string) => void;
  suppliers: Supplier[];
  showQuickAddSupplier: boolean;
  setShowQuickAddSupplier: (val: boolean) => void;
  quickSupplierName: string;
  setQuickSupplierName: (val: string) => void;
  quickSupplierPhone: string;
  setQuickSupplierPhone: (val: string) => void;
  onQuickAddSupplier: () => void;
}

export const PurchaseInvoiceGeneralForm: React.FC<PurchaseInvoiceGeneralFormProps> = ({
  invoiceDate,
  setInvoiceDate,
  selectedSupplierId,
  onSupplierSelect,
  supplierName,
  setSupplierName,
  supplierInvoiceNumber,
  setSupplierInvoiceNumber,
  suppliers,
  showQuickAddSupplier,
  setShowQuickAddSupplier,
  quickSupplierName,
  setQuickSupplierName,
  quickSupplierPhone,
  setQuickSupplierPhone,
  onQuickAddSupplier,
}) => {
  return (
    <>
      {/* General Info Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 bg-slate-50 p-3 sm:p-4 rounded-xl border border-slate-200">
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1">
            <Calendar className="w-3.5 h-3.5 text-indigo-600" />
            تاريخ الفاتورة *
          </label>
          <input
            type="date"
            className="w-full p-2.5 border border-slate-300 rounded-lg outline-none focus:border-indigo-500 text-sm bg-white"
            value={invoiceDate}
            onChange={(e) => setInvoiceDate(e.target.value)}
          />
        </div>

        <div>
          <div className="flex justify-between items-center mb-1">
            <label className="block text-xs font-bold text-slate-700 flex items-center gap-1">
              <Building2 className="w-3.5 h-3.5 text-indigo-600" />
              المورد *
            </label>
            <button
              type="button"
              onClick={() => setShowQuickAddSupplier(!showQuickAddSupplier)}
              className="text-xs text-indigo-600 hover:text-indigo-800 font-bold"
            >
              + مورد جديد
            </button>
          </div>
          <select
            className={`w-full p-2.5 border rounded-lg outline-none focus:border-indigo-500 text-sm font-bold bg-white transition-colors ${
              !supplierName ? 'border-amber-400 bg-amber-50/20' : 'border-slate-300'
            }`}
            value={selectedSupplierId}
            onChange={(e) => onSupplierSelect(e.target.value)}
          >
            <option value="">-- اختر المورد من القائمة * --</option>
            {suppliers.map((s) => (
              <option key={s.id} value={s.id}>
                {s.name} {s.phone ? `(${s.phone})` : ''}
              </option>
            ))}
            <option value="__manual__">✏️ إدخال اسم مورد آخر يدوياً...</option>
          </select>

          {selectedSupplierId === '__manual__' && (
            <input
              type="text"
              placeholder="اكتب اسم المورد هنا *"
              className="w-full mt-2 p-2 border border-indigo-400 rounded-lg text-sm font-bold bg-indigo-50/30 outline-none focus:border-indigo-600"
              value={supplierName}
              onChange={(e) => setSupplierName(e.target.value)}
              autoFocus
            />
          )}
          {!supplierName && (
            <div className="text-[11px] text-amber-600 mt-1 font-semibold">
              * يرجى تحديد المورد الذي تم الشراء منه.
            </div>
          )}
        </div>

        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1 flex items-center gap-1">
            <FileText className="w-3.5 h-3.5 text-indigo-600" />
            رقم فاتورة المورد (اختياري)
          </label>
          <input
            type="text"
            placeholder="رقم الفاتورة الورقية"
            className="w-full p-2.5 border border-slate-300 rounded-lg outline-none focus:border-indigo-500 text-sm font-mono bg-white"
            value={supplierInvoiceNumber}
            onChange={(e) => setSupplierInvoiceNumber(e.target.value)}
          />
        </div>
      </div>

      {/* Quick Add Supplier Drawer */}
      {showQuickAddSupplier && (
        <div className="bg-indigo-50/60 p-4 rounded-xl border border-indigo-200 animate-in fade-in duration-200">
          <div className="text-xs font-bold text-indigo-800 mb-2">إضافة مورد جديد سريعة:</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
            <input
              type="text"
              placeholder="اسم المورد أو الشركة *"
              className="p-2 border border-indigo-200 rounded-lg text-sm bg-white"
              value={quickSupplierName}
              onChange={(e) => setQuickSupplierName(e.target.value)}
            />
            <input
              type="text"
              placeholder="رقم الهاتف"
              className="p-2 border border-indigo-200 rounded-lg text-sm bg-white font-mono text-right"
              value={quickSupplierPhone}
              onChange={(e) => setQuickSupplierPhone(e.target.value)}
            />
          </div>
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowQuickAddSupplier(false)}
              className="px-3 py-1.5 rounded-lg text-xs font-bold text-slate-600 bg-white border border-slate-200 hover:bg-slate-50"
            >
              إلغاء
            </button>
            <button
              type="button"
              onClick={onQuickAddSupplier}
              className="px-4 py-1.5 rounded-lg text-xs font-bold text-white bg-indigo-600 hover:bg-indigo-700"
            >
              حفظ واختيار
            </button>
          </div>
        </div>
      )}
    </>
  );
};
