import React from 'react';
import { ChevronDown, ChevronUp, Trash2 } from 'lucide-react';
import type { Invoice, InvoiceItem, MasterMaterial } from '../../../../types';
import { isBatchLine } from '../../../../config/productionBatch';
import type { BatchLimit } from '../utils/batchInvoiceLines';
import { formatCurrency } from '../../../../utils/formatters';
import { ProductSpecsInline } from '../../../../components/ui/ProductSpecsInline';
import { InvoiceLinePricingControls, unitIsChosen } from './InvoiceLinePricingControls';
import { Badge } from '../../../../components/ui/Badge';
import { IconButton } from '../../../../components/ui/Button';
import { Input, MultilineInput } from '../../../../components/ui/Field';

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
  /** Final invoices: pieces each batch still has for this invoice. */
  batchLimitOf?: ReadonlyMap<string, BatchLimit>;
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
  batchLimitOf,
}) => {
  const batchLimit = (item: InvoiceItem) =>
    isBatchLine(item) && !item.isCustom && !item.isMaterial ? batchLimitOf?.get(item.serialNumber ?? '') : undefined;
  const editableQty = (item: InvoiceItem) =>
    invoiceType === 'مبدئية' || invoiceType === 'إنتاجية' || item.isCustom || item.isMaterial || isBatchLine(item);

  return (
    <div className="hidden md:block relative overflow-x-auto rounded-card border border-border-subtle">
      <table className="w-full text-start text-sm">
        <thead className="bg-surface-muted text-ink-muted text-xs border-b border-border-subtle">
          <tr>
            <th scope="col" className="p-2.5 text-center w-12 font-medium">
              #
            </th>
            <th scope="col" className="p-2.5 text-start font-medium min-w-56">
              البيان والمواصفات
            </th>
            <th scope="col" className="p-2.5 text-start font-medium min-w-36">
              الملاحظات <span className="font-normal">(اختياري)</span>
            </th>
            <th scope="col" className="p-2.5 text-center w-24 font-medium">
              الوحدة
            </th>
            {showSerialNumber && (
              <th scope="col" className="p-2.5 text-center w-28 font-medium">
                S/N
              </th>
            )}
            <th scope="col" className="p-2.5 text-center w-24 font-medium">
              الكمية
            </th>
            <th scope="col" className="p-2.5 text-center w-32 font-medium">
              سعر الوحدة (د.ل)
            </th>
            <th scope="col" className="p-2.5 text-center w-28 font-medium">
              الإجمالي
            </th>
            <th scope="col" className="p-2.5 w-12">
              <span className="sr-only">إجراءات</span>
            </th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border-subtle">
          {items.map((item, idx) => (
            <tr key={idx} className="align-top hover:bg-surface-muted/60">
              <td className="p-1.5 text-center">
                <div className="flex flex-col items-center gap-0.5">
                  <IconButton
                    icon={ChevronUp}
                    label="نقل البند للأعلى"
                    size="sm"
                    disabled={idx === 0}
                    onClick={() => onMoveItem(idx, 'up')}
                  />
                  <span className="text-xs text-ink-muted tabular-nums select-none">{idx + 1}</span>
                  <IconButton
                    icon={ChevronDown}
                    label="نقل البند للأسفل"
                    size="sm"
                    disabled={idx === items.length - 1}
                    onClick={() => onMoveItem(idx, 'down')}
                  />
                </div>
              </td>
              <td className="p-2.5">
                {item.isCustom || item.isMaterial ? (
                  <>
                    <MultilineInput
                      aria-label={`بيان البند ${idx + 1}`}
                      className="font-medium"
                      placeholder="اسم المادة أو البيان..."
                      value={item.desc}
                      onChange={(e) => onItemChange(idx, 'desc', e.target.value)}
                    />
                    <InvoiceLinePricingControls
                      item={item}
                      material={
                        item.isMaterial && item.materialId != null
                          ? materialsById.get(String(item.materialId).replace(/\.0$/, '').trim())
                          : undefined
                      }
                      onPatch={(patch) => onItemPatch(idx, patch)}
                    />
                  </>
                ) : (
                  <>
                    <div className="font-semibold text-ink pt-2 whitespace-pre-line">{item.desc}</div>
                    <div className="text-xs text-ink-muted mt-1 flex flex-wrap items-center gap-1.5">
                      <ProductSpecsInline item={item} className="tabular-nums" valueClassName="" />
                      {item.mfgStatus && <Badge tone="success">الحالة: {item.mfgStatus}</Badge>}
                      {item.specialty && <Badge tone="warning">المجال: {item.specialty}</Badge>}
                    </div>
                  </>
                )}
              </td>
              <td className="p-2.5">
                <MultilineInput
                  aria-label={`ملاحظات البند ${idx + 1}`}
                  className="text-xs"
                  placeholder="ملاحظات البند (اختياري)..."
                  value={item.notes || ''}
                  onChange={(e) => onItemChange(idx, 'notes', e.target.value)}
                />
              </td>
              <td className="p-2.5">
                <Input
                  type="text"
                  aria-label={`وحدة البند ${idx + 1}`}
                  className="text-center text-xs"
                  readOnly={unitIsChosen(item, materialsById)}
                  value={item.unit || (item.isMaterial ? 'قطعة' : 'بند')}
                  onChange={(e) => onItemChange(idx, 'unit', e.target.value)}
                  placeholder="الوحدة"
                />
              </td>
              {showSerialNumber && (
                <td className="p-2.5 pt-4.5 text-center text-brand-ink font-semibold tabular-nums">
                  <span dir="ltr">{item.isCustom || item.isMaterial ? '-' : item.serialNumber}</span>
                </td>
              )}
              <td className="p-2.5 text-center">
                {editableQty(item) ? (
                  <Input
                    type="number"
                    min={isBatchLine(item) ? 1 : '0.001'}
                    max={batchLimit(item)?.max}
                    step={isBatchLine(item) ? 1 : 'any'}
                    dir="ltr"
                    aria-label={`كمية البند ${idx + 1}`}
                    className="text-center font-semibold tabular-nums"
                    value={item.requestedQty ?? 1}
                    onChange={(e) => onItemChange(idx, 'requestedQty', e.target.value)}
                  />
                ) : (
                  <span className="inline-block pt-2 font-semibold text-ink tabular-nums">
                    {item.requestedQty || 1}
                  </span>
                )}
                {batchLimit(item) && (
                  <span
                    className={`block mt-1 text-[11px] ${
                      (Number(item.requestedQty) || 1) > batchLimit(item)!.max ? 'text-danger-ink font-bold' : 'text-ink-muted'
                    }`}
                  >
                    المتبقي {batchLimit(item)!.max}، الجاهز {batchLimit(item)!.ready}
                  </span>
                )}
              </td>
              <td className="p-2.5 text-center">
                <Input
                  type="number"
                  min="0"
                  step="any"
                  dir="ltr"
                  aria-label={`سعر الوحدة للبند ${idx + 1}`}
                  className="text-center font-semibold tabular-nums bg-brand-soft"
                  value={item.sellPrice ?? 0}
                  onChange={(e) => onItemChange(idx, 'sellPrice', e.target.value)}
                />
              </td>
              <td className="p-2.5 pt-4.5 text-center font-bold text-ink whitespace-nowrap tabular-nums">
                {formatCurrency((Number(item.sellPrice) || 0) * (Number(item.requestedQty) || 1))}
              </td>
              <td className="p-2.5 text-center">
                <IconButton
                  icon={Trash2}
                  label="حذف البند"
                  onClick={() => onRemoveItem(idx)}
                  className="hover:text-danger-ink hover:bg-danger-soft"
                />
              </td>
            </tr>
          ))}

          {items.length === 0 && (
            <tr>
              <td colSpan={showSerialNumber ? 9 : 8} className="p-8 text-center text-sm text-ink-muted">
                لم يتم إضافة أي مواد أو بنود بعد. استخدم الخيارات أدناه لاختيار مواد من المخزن أو إضافة بنود مخصصة.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
};
