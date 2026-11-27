import React from 'react';
import { ShoppingBag, Plus, Trash2 } from 'lucide-react';
import { formatCurrency } from '../../../utils/formatters';
import type { MasterMaterial } from '../../../types';

export interface PurchaseInvoiceItemsTableProps {
  items: Array<{
    id: string;
    itemName: string;
    unit: string;
    qty: number;
    unitPrice: number;
    totalPrice: number;
  }>;
  masterMaterials: MasterMaterial[];
  hasAttachments: boolean;
  onAddItem: () => void;
  onRemoveItem: (index: number) => void;
  onItemChange: (
    index: number,
    field: 'itemName' | 'unit' | 'qty' | 'unitPrice',
    val: string | number
  ) => void;
}

export const PurchaseInvoiceItemsTable: React.FC<PurchaseInvoiceItemsTableProps> = ({
  items,
  masterMaterials,
  hasAttachments,
  onAddItem,
  onRemoveItem,
  onItemChange,
}) => {
  return (
    <div>
      <div className="flex justify-between items-center mb-2 flex-wrap gap-2">
        <div>
          <h3 className="font-bold text-slate-800 text-sm flex items-center gap-2">
            <ShoppingBag className="w-4 h-4 text-indigo-600" />
            بنود ومواد الفاتورة
            {hasAttachments && (
              <span className="text-[11px] font-normal text-slate-500">
                (اختياري في حال وجود صورة الفاتورة)
              </span>
            )}
          </h3>
          <p className="text-[11px] text-slate-500 mt-0.5">
            💡 يمكنك كتابة أي بند حر هنا دون التقيد بقائمة المواد، وتقوم القائمة باقتراح المواد المسجلة لمساعدتك في سرعة الإدخال.
          </p>
        </div>
        <button
          type="button"
          onClick={onAddItem}
          className="bg-indigo-50 text-indigo-700 hover:bg-indigo-100 px-3 py-1.5 rounded-lg font-bold text-xs flex items-center gap-1 transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          إضافة بند جديد
        </button>
      </div>

      <div className="border border-slate-200 rounded-xl overflow-hidden shadow-sm bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-start text-sm min-w-[550px]">
            <thead className="bg-slate-100 text-slate-700 border-b border-slate-200 text-xs">
              <tr>
                <th className="p-2.5 w-8 text-center">#</th>
                <th className="p-2.5">اسم البند / المادة</th>
                <th className="p-2.5 w-24 text-center">الوحدة</th>
                <th className="p-2.5 w-20 text-center">الكمية</th>
                <th className="p-2.5 w-28 text-center">سعر الوحدة</th>
                <th className="p-2.5 w-28 text-center">الإجمالي</th>
                <th className="p-2.5 w-10 text-center"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.map((item, idx) => (
                <tr key={item.id} className="hover:bg-slate-50/50">
                  <td className="p-2 text-center text-slate-400 font-mono text-xs">{idx + 1}</td>
                  <td className="p-2">
                    <input
                      type="text"
                      list={`mats-list-${idx}`}
                      placeholder="مثال: حديد زاوية 40x40"
                      className="w-full p-2 border border-slate-200 rounded-lg text-sm font-bold text-slate-800 outline-none focus:border-indigo-500"
                      value={item.itemName}
                      onChange={(e) => onItemChange(idx, 'itemName', e.target.value)}
                    />
                    <datalist id={`mats-list-${idx}`}>
                      {masterMaterials.map((m, mIdx) => (
                        <option key={m.id || mIdx} value={m.name} />
                      ))}
                    </datalist>
                  </td>
                  <td className="p-2">
                    <input
                      type="text"
                      placeholder="قطعة"
                      className="w-full p-2 border border-slate-200 rounded-lg text-xs text-center text-slate-700 outline-none focus:border-indigo-500"
                      value={item.unit}
                      onChange={(e) => onItemChange(idx, 'unit', e.target.value)}
                    />
                  </td>
                  <td className="p-2">
                    <input
                      type="number"
                      min="0"
                      step="any"
                      className="w-full p-2 border border-slate-200 rounded-lg text-sm text-center font-bold text-slate-800 outline-none focus:border-indigo-500"
                      value={item.qty}
                      onChange={(e) => onItemChange(idx, 'qty', e.target.value)}
                    />
                  </td>
                  <td className="p-2">
                    <input
                      type="number"
                      min="0"
                      step="any"
                      className="w-full p-2 border border-slate-200 rounded-lg text-sm text-center font-mono font-bold text-slate-800 outline-none focus:border-indigo-500"
                      value={item.unitPrice}
                      onChange={(e) => onItemChange(idx, 'unitPrice', e.target.value)}
                    />
                  </td>
                  <td className="p-2 text-center font-mono font-black text-indigo-700 dir-ltr text-sm">
                    {formatCurrency(item.totalPrice)}
                  </td>
                  <td className="p-2 text-center">
                    <button
                      type="button"
                      onClick={() => onRemoveItem(idx)}
                      className="text-slate-400 hover:text-red-500 p-1.5 rounded transition-colors"
                      title="حذف البند"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </td>
                </tr>
              ))}
              {items.length === 0 && (
                <tr>
                  <td colSpan={7} className="p-4 text-center text-xs text-slate-400">
                    لم يتم إدراج أي بنود. يمكنك الضغط على &quot;+ إضافة بند جديد&quot; أو حفظ الفاتورة بالصورة فقط كمسودة.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
