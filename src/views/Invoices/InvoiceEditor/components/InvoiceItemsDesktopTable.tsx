import React from 'react';
import { ChevronDown, ChevronUp, Trash2 } from 'lucide-react';
import type { Invoice, InvoiceItem, MasterMaterial } from '../../../../types';
import { formatCurrency } from '../../../../utils/formatters';
import { ProductSpecsInline } from '../../../../components/ui/ProductSpecsInline';
import { InvoiceLinePricingControls } from './InvoiceLinePricingControls';

export interface InvoiceItemsDesktopTableProps {
  items: InvoiceItem[];
  invoiceType: Invoice['type'];
  showSerialNumber: boolean;
  onItemChange: (index: number, field: keyof InvoiceItem, value: string | number) => void;
  onMoveItem: (index: number, direction: 'up' | 'down') => void;
  onRemoveItem: (index: number) => void;
  /** Sets several line fields at once (grade price, measured quantity). */
  onItemPatch: (index: number, patch: Partial<InvoiceItem>) => void;
  /** Master materials by normalized id, for grade prices on material lines. */
  materialsById: ReadonlyMap<string, MasterMaterial>;
}

export const InvoiceItemsDesktopTable: React.FC<InvoiceItemsDesktopTableProps> = ({
  items,
  invoiceType,
  showSerialNumber,
  onItemChange,
  onMoveItem,
  onRemoveItem,
  onItemPatch,
  materialsById,
}) => {
  return (
    <div className="hidden md:block overflow-x-auto rounded-lg border border-slate-200">
      <table className="w-full text-start text-sm">
        <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
          <tr>
            <th className="p-3 text-center w-14">#</th>
            <th className="p-3 text-start w-4/12">البيان والمواصفات</th>
            <th className="p-3 text-start w-3/12">
              الملاحظات <span className="text-slate-400 text-xs font-normal">(اختياري)</span>
            </th>
            <th className="p-3 text-center w-24">الوحدة</th>
            {showSerialNumber && <th className="p-3 text-center w-28">S/N</th>}
            <th className="p-3 text-center w-24">الكمية</th>
            <th className="p-3 text-center w-32">سعر الوحدة (د.ل)</th>
            <th className="p-3 text-center w-28">الإجمالي</th>
            <th className="p-3 text-center w-12"></th>
          </tr>
        </thead>
        <tbody>
          {items.map((item, idx) => (
            <tr key={idx} className="border-b border-slate-100 hover:bg-slate-50">
              <td className="p-2 text-center align-middle">
                <div className="flex flex-col items-center justify-center gap-0.5">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => onMoveItem(idx, 'up')}
                    className="p-1 rounded hover:bg-slate-200 text-slate-500 hover:text-blue-600 disabled:opacity-20 disabled:hover:bg-transparent disabled:hover:text-slate-500 transition-colors"
                    title="نقل البند للأعلى"
                  >
                    <ChevronUp className="w-4 h-4" />
                  </button>
                  <span className="text-[11px] font-bold text-slate-400 select-none tabular-nums">
                    {idx + 1}
                  </span>
                  <button
                    type="button"
                    disabled={idx === items.length - 1}
                    onClick={() => onMoveItem(idx, 'down')}
                    className="p-1 rounded hover:bg-slate-200 text-slate-500 hover:text-blue-600 disabled:opacity-20 disabled:hover:bg-transparent disabled:hover:text-slate-500 transition-colors"
                    title="نقل البند للأسفل"
                  >
                    <ChevronDown className="w-4 h-4" />
                  </button>
                </div>
              </td>
              <td className="p-3">
                {item.isCustom || item.isMaterial ? (
                  <>
                    <input
                      type="text"
                      className="w-full p-2 border border-slate-300 rounded outline-none focus:border-blue-500 font-medium"
                      placeholder="اسم المادة أو البيان..."
                      value={item.desc}
                      onChange={(e) => onItemChange(idx, 'desc', e.target.value)}
                    />
                    <InvoiceLinePricingControls
                      item={item}
                      material={item.isMaterial && item.materialId != null ? materialsById.get(String(item.materialId).replace(/\.0$/, '').trim()) : undefined}
                      onPatch={(patch) => onItemPatch(idx, patch)}
                    />
                  </>
                ) : (
                  <>
                    <div className="font-bold text-slate-800">{item.desc}</div>
                    <div className="text-xs text-slate-500 mt-1 flex flex-wrap items-center gap-2">
                      <ProductSpecsInline item={item} className="tabular-nums" valueClassName="" />
                      {item.mfgStatus && (
                        <span className="text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded font-bold border border-emerald-200">
                          الحالة: {item.mfgStatus}
                        </span>
                      )}
                      {item.specialty && (
                        <span className="text-amber-800 bg-amber-50 px-1.5 py-0.5 rounded font-bold border border-amber-200">
                          المجال: {item.specialty}
                        </span>
                      )}
                    </div>
                  </>
                )}
              </td>
              <td className="p-3">
                <input
                  type="text"
                  className="w-full p-2 bg-white border border-slate-300 rounded-lg outline-none text-xs text-slate-700 placeholder-slate-400 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-colors"
                  placeholder="ملاحظات البند (اختياري)..."
                  value={item.notes || ''}
                  onChange={(e) => onItemChange(idx, 'notes', e.target.value)}
                />
              </td>
              <td className="p-3 text-center">
                <input
                  type="text"
                  className="w-full p-2 border border-slate-300 rounded text-center outline-none focus:border-blue-500 text-xs font-semibold"
                  value={item.unit || (item.isMaterial ? 'قطعة' : 'بند')}
                  onChange={(e) => onItemChange(idx, 'unit', e.target.value)}
                  placeholder="الوحدة"
                />
              </td>
              {showSerialNumber && (
                <td className="p-3 text-center font-mono text-blue-600 font-bold tabular-nums">
                  {item.isCustom || item.isMaterial ? '-' : item.serialNumber}
                </td>
              )}
              <td className="p-3 text-center">
                {invoiceType === 'مبدئية' || invoiceType === 'إنتاجية' || item.isCustom || item.isMaterial ? (
                  <input
                    type="number"
                    min="0.001"
                    step="any"
                    className="w-full p-2 border border-slate-300 rounded text-center outline-none focus:border-blue-500 font-bold tabular-nums"
                    value={item.requestedQty ?? 1}
                    onChange={(e) => onItemChange(idx, 'requestedQty', e.target.value)}
                  />
                ) : (
                  <span className="font-bold text-slate-700 tabular-nums">{item.requestedQty || 1}</span>
                )}
              </td>
              <td className="p-3 text-center">
                <input
                  type="number"
                  min="0"
                  step="any"
                  className="w-full p-2 border border-blue-300 bg-blue-50 rounded text-center outline-none focus:border-blue-500 font-bold text-blue-700 tabular-nums"
                  value={item.sellPrice ?? 0}
                  onChange={(e) => onItemChange(idx, 'sellPrice', e.target.value)}
                />
              </td>
              <td className="p-3 text-center font-bold text-slate-700 dir-ltr whitespace-nowrap tabular-nums">
                {formatCurrency((Number(item.sellPrice) || 0) * (Number(item.requestedQty) || 1))}
              </td>
              <td className="p-3 text-center">
                <button
                  onClick={() => onRemoveItem(idx)}
                  className="text-slate-400 hover:text-red-500 p-1.5 bg-white border rounded shadow-sm transition-colors"
                  title="حذف البند"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </td>
            </tr>
          ))}

          {items.length === 0 && (
            <tr>
              <td colSpan={showSerialNumber ? 9 : 8} className="p-8 text-center text-slate-400 bg-slate-50/50">
                لم يتم إضافة أي مواد أو بنود بعد. استخدم الخيارات أدناه لاختيار مواد من المخزن أو إضافة بنود مخصصة.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
};
