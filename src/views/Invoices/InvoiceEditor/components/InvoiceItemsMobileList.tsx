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
import { Card } from '../../../../components/ui/Card';
import { Field, Input, MultilineInput } from '../../../../components/ui/Field';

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
  /** Final invoices: pieces each batch still has for this invoice. */
  batchLimitOf?: ReadonlyMap<string, BatchLimit>;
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
  batchLimitOf,
}) => {
  return (
    <div className="block md:hidden space-y-3">
      {items.length === 0 ? (
        <div className="p-6 text-center text-ink-muted rounded-card border border-dashed border-border-strong text-sm">
          لم يتم إضافة أي مواد أو بنود بعد. استخدم الخيارات أدناه للإضافة.
        </div>
      ) : (
        items.map((item, idx) => {
          const n = idx + 1;
          const editableQty = invoiceType === 'مبدئية' || invoiceType === 'إنتاجية' || item.isCustom || item.isMaterial || isBatchLine(item);
          const batch =
            isBatchLine(item) && !item.isCustom && !item.isMaterial ? batchLimitOf?.get(item.serialNumber ?? '') : undefined;
          return (
            <Card key={idx} className="space-y-3 p-3.5">
              <div className="flex justify-between items-center gap-2 border-b border-border-subtle pb-2">
                <div className="flex items-center gap-1.5 min-w-0 flex-wrap">
                  <IconButton
                    icon={ChevronUp}
                    label="نقل البند للأعلى"
                    size="sm"
                    disabled={idx === 0}
                    onClick={() => onMoveItem(idx, 'up')}
                  />
                  <IconButton
                    icon={ChevronDown}
                    label="نقل البند للأسفل"
                    size="sm"
                    disabled={idx === items.length - 1}
                    onClick={() => onMoveItem(idx, 'down')}
                  />
                  <Badge tone="brand">
                    <span className="tabular-nums">بند {n}</span>
                    {item.isMaterial ? ' • مادة' : item.isCustom ? ' • مخصص' : ''}
                  </Badge>
                  {showSerialNumber && item.serialNumber && (
                    <Badge tone="neutral">
                      S/N: <span dir="ltr">{item.serialNumber}</span>
                    </Badge>
                  )}
                </div>
                <IconButton
                  icon={Trash2}
                  label="حذف البند"
                  onClick={() => onRemoveItem(idx)}
                  className="text-danger-ink hover:bg-danger-soft"
                />
              </div>

              {item.isCustom || item.isMaterial ? (
                <Field label="البيان والمواصفات">
                  {({ id }) => (
                    <>
                      <MultilineInput
                        id={id}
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
                  )}
                </Field>
              ) : (
                <div>
                  <div className="text-sm font-medium text-ink-muted mb-1">البيان والمواصفات</div>
                  <div className="bg-surface-muted p-2.5 rounded-control">
                    <div className="font-semibold text-ink text-sm whitespace-pre-line">{item.desc}</div>
                    <div className="text-xs text-ink-muted mt-1 flex flex-wrap items-center gap-1.5">
                      <ProductSpecsInline item={item} className="tabular-nums" valueClassName="" />
                      {item.mfgStatus && <Badge tone="success">الحالة: {item.mfgStatus}</Badge>}
                      {item.specialty && <Badge tone="warning">المجال: {item.specialty}</Badge>}
                    </div>
                  </div>
                </div>
              )}

              <Field label="ملاحظات البند (اختياري)">
                {({ id }) => (
                  <MultilineInput
                    id={id}
                    className="text-sm"
                    placeholder="ملاحظات البند (اختياري)..."
                    value={item.notes || ''}
                    onChange={(e) => onItemChange(idx, 'notes', e.target.value)}
                  />
                )}
              </Field>

              <div className="grid grid-cols-3 gap-2">
                <Field label="الوحدة">
                  {({ id }) => (
                    <Input
                      id={id}
                      type="text"
                      className="text-center px-1.5"
                      readOnly={unitIsChosen(item, materialsById)}
                      value={item.unit || (item.isMaterial ? 'قطعة' : 'بند')}
                      onChange={(e) => onItemChange(idx, 'unit', e.target.value)}
                      placeholder="الوحدة"
                    />
                  )}
                </Field>
                <Field label={batch ? `الكمية (المتبقي ${batch.max})` : 'الكمية'}>
                  {({ id }) =>
                    editableQty ? (
                      <Input
                        id={id}
                        type="number"
                        min={isBatchLine(item) ? 1 : '0.001'}
                        max={batch?.max}
                        step={isBatchLine(item) ? 1 : 'any'}
                        dir="ltr"
                        className="text-center px-1.5 font-semibold tabular-nums"
                        value={item.requestedQty ?? 1}
                        onChange={(e) => onItemChange(idx, 'requestedQty', e.target.value)}
                      />
                    ) : (
                      <div
                        id={id}
                        className="min-h-10 flex items-center justify-center bg-surface-muted rounded-control font-semibold text-ink tabular-nums"
                      >
                        {item.requestedQty || 1}
                      </div>
                    )
                  }
                </Field>
                <Field label="سعر الوحدة">
                  {({ id }) => (
                    <Input
                      id={id}
                      type="number"
                      min="0"
                      step="any"
                      dir="ltr"
                      className="text-center px-1.5 font-semibold tabular-nums bg-brand-soft"
                      value={item.sellPrice ?? 0}
                      onChange={(e) => onItemChange(idx, 'sellPrice', e.target.value)}
                    />
                  )}
                </Field>
              </div>

              <div className="flex justify-between items-center bg-surface-muted px-3 py-2 rounded-control">
                <span className="text-xs text-ink-muted">إجمالي البند</span>
                <span className="text-sm font-bold text-ink tabular-nums whitespace-nowrap">
                  {formatCurrency((Number(item.sellPrice) || 0) * (Number(item.requestedQty) || 1))}
                </span>
              </div>
            </Card>
          );
        })
      )}
    </div>
  );
};
