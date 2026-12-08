import React from 'react';
import { ChevronDown, ChevronUp, Trash2 } from 'lucide-react';
import type { Invoice, InvoiceItem, MasterMaterial } from '../../../../types';
import { formatCurrency } from '../../../../utils/formatters';
import { ProductSpecsInline } from '../../../../components/ui/ProductSpecsInline';
import { InvoiceLinePricingControls } from './InvoiceLinePricingControls';

export interface InvoiceItemsMobileListProps {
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

export const InvoiceItemsMobileList: React.FC<InvoiceItemsMobileListProps> = ({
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
    <div className="block md:hidden space-y-3">
      {items.length === 0 ? (
        <div className="p-6 text-center text-slate-400 bg-slate-50 rounded-xl border border-dashed border-slate-300 text-sm">
          لم يتم إضافة أي مواد أو بنود بعد. استخدم الخيارات أدناه للإضافة.
        </div>
      ) : (
        items.map((item, idx) => (
          <div key={idx} className="bg-slate-50 border border-slate-200 rounded-xl p-3.5 shadow-sm space-y-3">
            <div className="flex justify-between items-center border-b border-slate-200 pb-2">
              <div className="flex items-center gap-1.5">
                <div className="flex items-center bg-white border border-slate-200 rounded-lg p-0.5 shadow-2xs">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => onMoveItem(idx, 'up')}
                    className="p-1 text-slate-500 hover:text-blue-600 disabled:opacity-20 transition-colors"
                    title="نقل البند للأعلى"
                  >
                    <ChevronUp className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === items.length - 1}
                    onClick={() => onMoveItem(idx, 'down')}
                    className="p-1 text-slate-500 hover:text-blue-600 disabled:opacity-20 transition-colors"
                    title="نقل البند للأسفل"
                  >
                    <ChevronDown className="w-3.5 h-3.5" />
                  </button>
                </div>
                <span className="text-xs font-bold px-2 py-0.5 rounded bg-blue-100 text-blue-700 tabular-nums">
                  بند #{idx + 1} {item.isMaterial ? '• مادة' : item.isCustom ? '• مخصص' : ''}
                  {showSerialNumber && item.serialNumber && ` • S/N: ${item.serialNumber}`}
                </span>
              </div>
              <button
                onClick={() => onRemoveItem(idx)}
                className="text-red-500 hover:text-red-700 p-1.5 bg-white border border-red-200 rounded-lg shadow-sm transition-colors"
                title="حذف البند"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-600 mb-1">البيان والمواصفات</label>
              {item.isCustom || item.isMaterial ? (
                <>
                  <input
                    type="text"
                    className="w-full p-2 bg-white border border-slate-300 rounded-lg outline-none focus:border-blue-500 text-sm font-medium"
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
                <div className="bg-white p-2 border border-slate-200 rounded-lg">
                  <div className="font-bold text-slate-800 text-sm">{item.desc}</div>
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
                </div>
              )}
            </div>

            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                ملاحظات البند <span className="text-slate-400 font-normal text-[11px]">(اختياري)</span>
              </label>
              <input
                type="text"
                className="w-full p-2 bg-white border border-slate-300 rounded-lg outline-none text-xs text-slate-700 placeholder-slate-400 focus:border-blue-500 focus:ring-1 focus:ring-blue-500 transition-colors"
                placeholder="ملاحظات البند (اختياري)..."
                value={item.notes || ''}
                onChange={(e) => onItemChange(idx, 'notes', e.target.value)}
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">الوحدة</label>
                <input
                  type="text"
                  className="w-full p-2 bg-white border border-slate-300 rounded-lg text-center outline-none focus:border-blue-500 text-xs font-semibold"
                  value={item.unit || (item.isMaterial ? 'قطعة' : 'بند')}
                  onChange={(e) => onItemChange(idx, 'unit', e.target.value)}
                  placeholder="الوحدة"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">الكمية</label>
                {invoiceType === 'مبدئية' || invoiceType === 'إنتاجية' || item.isCustom || item.isMaterial ? (
                  <input
                    type="number"
                    min="0.001"
                    step="any"
                    className="w-full p-2 bg-white border border-slate-300 rounded-lg text-center outline-none focus:border-blue-500 font-bold text-sm tabular-nums"
                    value={item.requestedQty ?? 1}
                    onChange={(e) => onItemChange(idx, 'requestedQty', e.target.value)}
                  />
                ) : (
                  <div className="p-2 bg-slate-200 text-slate-700 rounded-lg text-center font-bold text-sm tabular-nums">
                    {item.requestedQty || 1}
                  </div>
                )}
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-600 mb-1">سعر الوحدة</label>
                <input
                  type="number"
                  min="0"
                  step="any"
                  className="w-full p-2 bg-blue-50 border border-blue-300 rounded-lg text-center outline-none focus:border-blue-500 font-bold text-blue-700 text-sm tabular-nums"
                  value={item.sellPrice ?? 0}
                  onChange={(e) => onItemChange(idx, 'sellPrice', e.target.value)}
                />
              </div>
            </div>

            <div className="flex justify-between items-center bg-white px-3 py-2 rounded-lg border border-slate-200">
              <span className="text-xs font-bold text-slate-500">إجمالي البند:</span>
              <span className="text-sm font-bold text-blue-600 dir-ltr tabular-nums">
                {formatCurrency((Number(item.sellPrice) || 0) * (Number(item.requestedQty) || 1))}
              </span>
            </div>
          </div>
        ))
      )}
    </div>
  );
};
