import React from 'react';
import { ShoppingBag, Plus, Trash2 } from 'lucide-react';
import { Input } from '../../../components/ui/Field';
import { Button, IconButton } from '../../../components/ui/Button';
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
  onItemChange: (index: number, field: 'itemName' | 'unit' | 'qty' | 'unitPrice', val: string | number) => void;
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
    <section className="space-y-2">
      <div className="flex justify-between items-start flex-wrap gap-2">
        <div>
          <h3 className="font-bold text-ink text-sm flex flex-wrap items-center gap-2">
            <ShoppingBag className="w-4 h-4 text-brand-ink" aria-hidden="true" />
            بنود ومواد الفاتورة
            {hasAttachments && (
              <span className="text-xs font-normal text-ink-muted">(اختياري في حال وجود صورة الفاتورة)</span>
            )}
          </h3>
          <p className="text-xs text-ink-muted mt-0.5">
            يمكنك كتابة أي بند حر هنا دون التقيد بقائمة المواد، وتقوم القائمة باقتراح المواد المسجلة لمساعدتك في سرعة
            الإدخال.
          </p>
        </div>
        <Button variant="soft" size="sm" icon={Plus} onClick={onAddItem}>
          إضافة بند جديد
        </Button>
      </div>

      <div className="relative overflow-x-auto border border-border-subtle rounded-card bg-surface-card">
        <table className="w-full text-start text-sm min-w-[40rem]">
          <thead className="bg-surface-muted text-ink-muted border-b border-border-subtle text-xs">
            <tr>
              <th className="p-2 w-8 text-center">#</th>
              <th className="p-2 text-start">اسم البند / المادة</th>
              <th className="p-2 w-24 text-center">الوحدة</th>
              <th className="p-2 w-20 text-center">الكمية</th>
              <th className="p-2 w-28 text-center">سعر الوحدة</th>
              <th className="p-2 w-28 text-center">الإجمالي</th>
              <th className="p-2 w-11 text-center">
                <span className="sr-only">حذف</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle">
            {items.map((item, idx) => (
              <tr key={item.id} className="hover:bg-surface-muted/50">
                <td className="p-1.5 text-center text-ink-muted font-mono text-xs">{idx + 1}</td>
                <td className="p-1.5">
                  <Input
                    type="text"
                    list={`mats-list-${idx}`}
                    aria-label={`اسم البند ${idx + 1}`}
                    placeholder="مثال: حديد زاوية 40x40"
                    className="font-semibold"
                    value={item.itemName}
                    onChange={(e) => onItemChange(idx, 'itemName', e.target.value)}
                  />
                  <datalist id={`mats-list-${idx}`}>
                    {masterMaterials.map((m, mIdx) => (
                      <option key={m.id || mIdx} value={m.name} />
                    ))}
                  </datalist>
                </td>
                <td className="p-1.5">
                  <Input
                    type="text"
                    aria-label={`وحدة البند ${idx + 1}`}
                    placeholder="قطعة"
                    className="text-center px-1!"
                    value={item.unit}
                    onChange={(e) => onItemChange(idx, 'unit', e.target.value)}
                  />
                </td>
                <td className="p-1.5">
                  <Input
                    type="number"
                    min="0"
                    step="any"
                    aria-label={`كمية البند ${idx + 1}`}
                    className="text-center px-1!"
                    value={item.qty}
                    onChange={(e) => onItemChange(idx, 'qty', e.target.value)}
                  />
                </td>
                <td className="p-1.5">
                  <Input
                    type="number"
                    min="0"
                    step="any"
                    aria-label={`سعر وحدة البند ${idx + 1}`}
                    className="text-center font-mono px-1!"
                    value={item.unitPrice}
                    onChange={(e) => onItemChange(idx, 'unitPrice', e.target.value)}
                  />
                </td>
                <td className="p-1.5 text-center font-mono font-bold text-ink tabular-nums">
                  {formatCurrency(item.totalPrice)}
                </td>
                <td className="p-1.5 text-center">
                  <IconButton
                    icon={Trash2}
                    label={`حذف البند ${idx + 1}`}
                    title="حذف البند"
                    variant="ghost"
                    className="text-danger-ink"
                    onClick={() => onRemoveItem(idx)}
                  />
                </td>
              </tr>
            ))}
            {items.length === 0 && (
              <tr>
                <td colSpan={7} className="p-4 text-center text-xs text-ink-muted">
                  لم يتم إدراج أي بنود. يمكنك الضغط على &quot;إضافة بند جديد&quot; أو حفظ الفاتورة بالصورة فقط كمسودة.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
};
