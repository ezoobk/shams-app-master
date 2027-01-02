import React from 'react';
import { Package, Truck, X, Plus, Search, AlertCircle, Trash2, Factory } from 'lucide-react';
import { Input, MultilineInput } from '../../../components/ui/Field';
import { Button, IconButton } from '../../../components/ui/Button';
import { Badge } from '../../../components/ui/Badge';
import { EmptyState } from '../../../components/ui/EmptyState';
import type { ShippingOrder, ShippingOrderItem, WorkOrder } from '../types';
import type { useFactoryProducts } from '../hooks/useFactoryProducts';
import { useProductFields } from '../../../hooks/useProductFields';
import { getPrimaryFieldLabel, type ProductFieldKey } from '../../../config/industryProfiles';
import { ProductSpecsInline } from '../../../components/ui/ProductSpecsInline';

export interface ShippingOrderItemsTableProps {
  editingShippingOrder: ShippingOrder;
  workOrders: WorkOrder[];
  factoryProducts: ReturnType<typeof useFactoryProducts>;
  handleAddNewRow: () => void;
  handleItemChange: (index: number, field: keyof ShippingOrderItem, value: string | number | undefined) => void;
  handleDeleteProduct: (index: number) => void;
}

export const ShippingOrderItemsTable: React.FC<ShippingOrderItemsTableProps> = ({
  editingShippingOrder,
  workOrders,
  factoryProducts,
  handleAddNewRow,
  handleItemChange,
  handleDeleteProduct,
}) => {
  const { fields: productFields } = useProductFields();
  const primaryLabel = getPrimaryFieldLabel(productFields) || 'المواصفة';
  const fieldLabel = (key: ProductFieldKey) => productFields.find((f) => f.key === key)?.label || '';
  const {
    productSearch,
    setProductSearch,
    showAddProducts,
    setShowAddProducts,
    availableFactoryProducts,
    filteredFactoryProducts,
    handleAddFactoryProduct,
  } = factoryProducts;

  const items = editingShippingOrder.items || [];
  const isCustom = Boolean(editingShippingOrder._isCustomOrder);
  const dimField = (idx: number, key: 'length' | 'width' | 'height', value: string | number | undefined) => (
    <Input
      type="text"
      placeholder={fieldLabel(key)}
      title={fieldLabel(key)}
      aria-label={`${fieldLabel(key) || key} للبند ${idx + 1}`}
      value={value || ''}
      onChange={(e) => handleItemChange(idx, key, e.target.value)}
      className="w-14 text-center px-1!"
    />
  );

  return (
    <section className="space-y-3">
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2">
        <div className="flex items-center gap-2">
          <Package className="w-5 h-5 text-brand-ink" aria-hidden="true" />
          <div>
            <h3 className="font-bold text-ink text-base flex items-center gap-2">
              جدول المواد والمنتجات المنقولة
              <Badge tone="brand">{items.length}</Badge>
            </h3>
            <p className="text-xs text-ink-muted">جدول تفاعلي قابل للإضافة والتعديل المباشر</p>
          </div>
        </div>

        {!isCustom ? (
          <Button
            size="sm"
            variant={showAddProducts ? 'secondary' : 'soft'}
            icon={showAddProducts ? X : Truck}
            aria-expanded={showAddProducts}
            onClick={() => setShowAddProducts(!showAddProducts)}
          >
            {showAddProducts
              ? 'إغلاق قائمة منتجات المصنع'
              : `اختيار من منتجات المصنع المباعة (${availableFactoryProducts.length})`}
          </Button>
        ) : (
          <Button size="sm" variant="soft" icon={Plus} onClick={handleAddNewRow}>
            إضافة بند جديد للجدول
          </Button>
        )}
      </div>

      {!isCustom && showAddProducts && (
        <div className="p-4 rounded-card border border-brand-soft-strong bg-brand-soft/40 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h4 className="font-bold text-sm text-ink flex items-center gap-1.5">
              <Truck className="w-4 h-4 text-brand-ink" aria-hidden="true" />
              منتجات المصنع الجاهزة والمباعة المتاحة للنقل ({availableFactoryProducts.length})
            </h4>
            <IconButton
              icon={X}
              label="إغلاق قائمة منتجات المصنع"
              size="sm"
              variant="ghost"
              onClick={() => setShowAddProducts(false)}
            />
          </div>

          <div className="flex flex-col sm:flex-row gap-2">
            <div className="relative flex-1">
              <Search
                className="w-4 h-4 text-ink-muted absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <Input
                type="search"
                aria-label="بحث في منتجات المصنع"
                placeholder={`بحث بالرقم التسلسلي (SN)، الوصف، ${primaryLabel}، الزبون...`}
                value={productSearch}
                onChange={(e) => setProductSearch(e.target.value)}
                className="ps-9"
              />
            </div>
            <div className="flex items-center shrink-0">
              {editingShippingOrder.customerName ? (
                <Badge tone="success" className="whitespace-normal!">
                  الزبون: {editingShippingOrder.customerName} (محصور لنفس الزبون تلقائياً)
                </Badge>
              ) : (
                <span className="text-xs text-ink-muted">
                  جميع المنتجات الجاهزة والمباعة المتاحة ({availableFactoryProducts.length})
                </span>
              )}
            </div>
          </div>

          <ul className="max-h-56 overflow-y-auto divide-y divide-border-subtle bg-surface-card border border-border-subtle rounded-control">
            {filteredFactoryProducts.length > 0 ? (
              filteredFactoryProducts.map((p, idx) => (
                <li key={idx} className="p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-bold text-ink text-sm">{p.desc || p.name}</span>
                      <Badge tone="neutral" className="font-mono">
                        <bdi>SN: {p.serialNumber}</bdi>
                      </Badge>
                      <Badge tone="success">
                        {p.availableQty === undefined ? 'جاهز ومباع' : `المتاح للنقل: ${p.availableQty}`}
                      </Badge>
                      {p.invoiceId && (
                        <Badge tone="info">
                          فاتورة نهائية: <bdi className="font-mono">{p.invoiceId}</bdi>
                        </Badge>
                      )}
                    </div>
                    <div className="text-xs text-ink-muted mt-1 flex gap-2 flex-wrap items-center">
                      <span>
                        الزبون: <strong className="text-ink">{p.customerName}</strong>
                      </span>
                      <ProductSpecsInline item={p} valueClassName="font-bold text-ink" />
                    </div>
                  </div>
                  <Button
                    size="sm"
                    icon={Plus}
                    onClick={() => handleAddFactoryProduct(p)}
                    className="self-end sm:self-auto"
                  >
                    إضافة للجدول
                  </Button>
                </li>
              ))
            ) : (
              <li className="p-6 text-center text-xs text-ink-muted">
                {editingShippingOrder.customerName
                  ? `لا توجد منتجات جاهزة ومباعة أخرى للزبون (${editingShippingOrder.customerName}).`
                  : 'لا توجد منتجات مصنع جاهزة ومباعة متاحة للنقل حالياً.'}
              </li>
            )}
          </ul>
        </div>
      )}

      <div className="border border-border-subtle rounded-card overflow-hidden bg-surface-card">
        {items.length === 0 ? (
          <EmptyState
            icon={AlertCircle}
            title="لا توجد بنود في أمر النقل حتى الآن"
            description={
              isCustom
                ? 'انقر على زر "إضافة بند جديد" للبدء في كتابة وتعديل المواد المنقولة في الجدول.'
                : 'انقر على زر "اختيار من منتجات المصنع" لإدراج المنتجات المباعة في الجدول.'
            }
            action={
              isCustom ? (
                <Button size="sm" icon={Plus} onClick={handleAddNewRow}>
                  إضافة أول بند للجدول
                </Button>
              ) : (
                <Button size="sm" icon={Truck} onClick={() => setShowAddProducts(true)}>
                  اختيار منتج من المصنع
                </Button>
              )
            }
          />
        ) : (
          <div className="relative overflow-x-auto">
            <table className="w-full min-w-[60rem] text-start text-xs">
              <thead className="bg-surface-muted text-ink-muted border-b border-border-subtle">
                <tr>
                  <th className="p-2 text-center w-10">#</th>
                  <th className="p-2 text-start min-w-[14rem]">
                    البيان / وصف المنتج
                    <span className="text-danger-ink ms-0.5" aria-hidden="true">
                      *
                    </span>
                  </th>
                  <th className="p-2 text-start w-36">الرقم التسلسلي (SN)</th>
                  <th className="p-2 text-center w-20">الكمية</th>
                  <th className="p-2 text-start w-32">{primaryLabel}</th>
                  <th className="p-2 text-center w-52">المواصفات</th>
                  <th className="p-2 text-start min-w-[11rem]">المحتويات / الملاحظات</th>
                  <th className="p-2 text-center w-12">
                    <span className="sr-only">حذف</span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border-subtle">
                {items.map((item, idx) => {
                  const isFactoryItem = Boolean(
                    item.workOrderId ||
                    workOrders.some((wo) =>
                      (wo.items || []).some(
                        (wi) => (wi.serialNumber || wi.sn)?.trim() === (item.serialNumber || item.sn)?.trim(),
                      ),
                    ),
                  );
                  return (
                    <tr key={idx} className="align-top hover:bg-surface-muted/50 transition-colors">
                      <td className="p-2 pt-4 text-center font-mono text-ink-muted">{idx + 1}</td>
                      <td className="p-1.5">
                        <div className="space-y-1">
                          <MultilineInput
                            aria-label={`وصف البند ${idx + 1}`}
                            value={item.desc || item.name || ''}
                            onChange={(e) => handleItemChange(idx, 'desc', e.target.value)}
                            placeholder="وصف المنتج أو المادة..."
                            className="font-semibold"
                          />
                          {isFactoryItem && (
                            <Badge tone="success">
                              <Factory className="w-3 h-3" aria-hidden="true" /> منتج مصنع مباع
                            </Badge>
                          )}
                        </div>
                      </td>
                      <td className="p-1.5">
                        <Input
                          type="text"
                          dir="ltr"
                          aria-label={`الرقم التسلسلي للبند ${idx + 1}`}
                          value={item.serialNumber || ''}
                          onChange={(e) => handleItemChange(idx, 'serialNumber', e.target.value)}
                          placeholder="SN-..."
                          className="font-mono text-end"
                        />
                      </td>
                      <td className="p-1.5">
                        {isCustom || item.batchQty != null ? (
                          <Input
                            type="number"
                            min={1}
                            step={item.batchQty != null ? 1 : 'any'}
                            dir="ltr"
                            aria-label={`الكمية للبند ${idx + 1}`}
                            value={item.qty ?? 1}
                            onChange={(e) => handleItemChange(idx, 'qty', e.target.value as unknown as number)}
                            className="text-center px-1! tabular-nums"
                          />
                        ) : (
                          <div className="pt-2.5 text-center tabular-nums">1</div>
                        )}
                      </td>
                      <td className="p-1.5">
                        <Input
                          type="text"
                          aria-label={`${primaryLabel} للبند ${idx + 1}`}
                          value={item.chassis || ''}
                          onChange={(e) => handleItemChange(idx, 'chassis', e.target.value)}
                          placeholder={primaryLabel}
                        />
                      </td>
                      <td className="p-1.5">
                        <div className="flex items-center justify-center gap-1">
                          {dimField(idx, 'length', item.length)}
                          <span className="text-ink-muted" aria-hidden="true">
                            ×
                          </span>
                          {dimField(idx, 'width', item.width)}
                          <span className="text-ink-muted" aria-hidden="true">
                            ×
                          </span>
                          {dimField(idx, 'height', item.height)}
                        </div>
                      </td>
                      <td className="p-1.5">
                        <MultilineInput
                          aria-label={`المحتويات والملاحظات للبند ${idx + 1}`}
                          value={item.contents || ''}
                          onChange={(e) => handleItemChange(idx, 'contents', e.target.value)}
                          placeholder="المحتويات، المرفقات، ملاحظات..."
                        />
                      </td>
                      <td className="p-1.5 text-center">
                        <IconButton
                          icon={Trash2}
                          label={`حذف البند ${idx + 1} من الجدول`}
                          title="حذف هذا السطر من الجدول"
                          variant="ghost"
                          className="text-danger-ink"
                          onClick={() => handleDeleteProduct(idx)}
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        <div className="p-3 bg-surface-muted border-t border-border-subtle flex justify-between items-center flex-wrap gap-2">
          <p className="text-xs text-ink-muted">
            إجمالي البنود في الجدول: <strong className="text-ink">{items.length}</strong> بند
          </p>
          {isCustom ? (
            <Button size="sm" variant="soft" icon={Plus} onClick={handleAddNewRow}>
              إضافة سطر جديد للجدول
            </Button>
          ) : (
            <Button size="sm" variant="soft" icon={Truck} onClick={() => setShowAddProducts(true)}>
              إضافة منتج من المصنع
            </Button>
          )}
        </div>
      </div>
    </section>
  );
};
