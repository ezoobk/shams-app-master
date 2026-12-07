import React from 'react';
import { Package, Truck, X, Plus, Search, AlertCircle, Trash2 } from 'lucide-react';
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
  handleItemChange: (index: number, field: keyof ShippingOrderItem, value: string) => void;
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

  return (
    <div>
      <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-2 mb-3 border-b border-slate-200 pb-3">
        <div className="flex items-center gap-2">
          <Package className="w-5 h-5 text-indigo-600" />
          <div>
            <h3 className="font-bold text-slate-800 text-base">جدول المواد والمنتجات المنقولة</h3>
            <p className="text-xs text-slate-500 font-medium">جدول تفاعلي قابل للإضافة والتعديل المباشر</p>
          </div>
          <span className="bg-indigo-100 text-indigo-700 font-bold px-2 py-0.5 rounded-full text-xs">
            {editingShippingOrder.items?.length || 0}
          </span>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {!editingShippingOrder._isCustomOrder ? (
            <button
              type="button"
              onClick={() => setShowAddProducts(!showAddProducts)}
              className={`px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors shadow-sm ${
                showAddProducts
                  ? 'bg-slate-200 text-slate-700 hover:bg-slate-300'
                  : 'bg-emerald-600 text-white hover:bg-emerald-700'
              }`}
            >
              {showAddProducts ? (
                <>
                  <X className="w-3.5 h-3.5" /> إغلاق قائمة منتجات المصنع
                </>
              ) : (
                <>
                  <Truck className="w-3.5 h-3.5" /> اختيار من منتجات المصنع المباعة ({availableFactoryProducts.length})
                </>
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleAddNewRow}
              className="bg-indigo-600 hover:bg-indigo-700 text-white px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 shadow-sm transition-colors"
            >
              <Plus className="w-4 h-4" />
              <span>+ إضافة بند جديد للجدول</span>
            </button>
          )}
        </div>
      </div>

      {!editingShippingOrder._isCustomOrder && showAddProducts && (
        <div className="mb-4 p-4 rounded-xl border-2 border-emerald-200 bg-emerald-50/40 animate-in fade-in zoom-in-95 duration-150">
          <div className="flex items-center justify-between mb-3 border-b border-emerald-100 pb-2">
            <div className="font-bold text-xs text-emerald-900 flex items-center gap-1.5">
              <Truck className="w-4 h-4 text-emerald-700" />
              <span>منتجات المصنع الجاهزة والمباعة المتاحة للنقل ({availableFactoryProducts.length})</span>
            </div>
            <button onClick={() => setShowAddProducts(false)} className="text-slate-400 hover:text-slate-600 p-1">
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="space-y-3">
            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative flex-1">
                <Search className="w-4 h-4 text-slate-400 absolute right-3 top-2.5" />
                <input
                  type="text"
                  placeholder={`بحث بالرقم التسلسلي (SN)، الوصف، ${primaryLabel}، الزبون...`}
                  value={productSearch}
                  onChange={(e) => setProductSearch(e.target.value)}
                  className="w-full pe-3 ps-9 py-2 bg-white border border-slate-300 rounded-lg text-xs outline-none focus:border-emerald-500"
                />
              </div>
              <div className="flex items-center gap-2 bg-white px-3 py-1.5 border border-slate-200 rounded-lg text-xs shrink-0 flex-wrap">
                {editingShippingOrder.customerName ? (
                  <span className="font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-md border border-emerald-200 flex items-center gap-1.5">
                    <span>الزبون: {editingShippingOrder.customerName}</span>
                    <span className="text-[10px] text-emerald-600 font-normal">(محصور لنفس الزبون تلقائياً)</span>
                  </span>
                ) : (
                  <span className="text-slate-500 font-medium">
                    جميع المنتجات الجاهزة والمباعة المتاحة ({availableFactoryProducts.length})
                  </span>
                )}
              </div>
            </div>

            <div className="max-h-56 overflow-y-auto divide-y divide-slate-100 bg-white border border-slate-200 rounded-xl">
              {filteredFactoryProducts.length > 0 ? (
                filteredFactoryProducts.map((p, idx) => (
                  <div key={idx} className="p-3 hover:bg-emerald-50/50 flex items-center justify-between gap-3 transition-colors">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-slate-800 text-sm">{p.desc || p.name}</span>
                        <span className="font-mono text-xs bg-slate-100 text-slate-700 font-bold px-2 py-0.5 rounded border border-slate-200">
                          SN: {p.serialNumber}
                        </span>
                        <span className="bg-emerald-100 text-emerald-800 font-bold text-[11px] px-2 py-0.5 rounded-full">جاهز ومباع</span>
                        {p.invoiceId && (
                          <span className="bg-indigo-50 text-indigo-700 font-mono text-[10px] px-2 py-0.5 rounded border border-indigo-100 font-bold">
                            فاتورة نهائية: {p.invoiceId}
                          </span>
                        )}
                      </div>
                      <div className="text-xs text-slate-500 mt-1 flex gap-2 flex-wrap items-center">
                        <span>الزبون: <strong className="text-slate-800 bg-slate-100 px-1.5 py-0.5 rounded font-bold">{p.customerName}</strong></span>
                        <ProductSpecsInline item={p} valueClassName="font-bold text-slate-700" />
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleAddFactoryProduct(p)}
                      className="bg-emerald-600 hover:bg-emerald-700 text-white px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1 shrink-0 transition-colors shadow-sm"
                    >
                      <Plus className="w-3.5 h-3.5" /> إضافة للجدول
                    </button>
                  </div>
                ))
              ) : (
                <div className="p-6 text-center text-xs text-slate-400">
                  {editingShippingOrder.customerName
                    ? `لا توجد منتجات جاهزة ومباعة أخرى للزبون (${editingShippingOrder.customerName}).`
                    : 'لا توجد منتجات مصنع جاهزة ومباعة متاحة للنقل حالياً.'}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="border border-slate-200 rounded-xl overflow-hidden shadow-xs bg-white">
        <div className="overflow-x-auto">
          <table className="w-full text-start border-collapse">
            <thead>
              <tr className="bg-slate-100/90 text-slate-700 text-xs font-bold border-b border-slate-200">
                <th className="p-2.5 text-center w-10">#</th>
                <th className="p-2.5 text-start min-w-[220px]">البيان / وصف المنتج *</th>
                <th className="p-2.5 text-start min-w-[140px]">الرقم التسلسلي (SN)</th>
                <th className="p-2.5 text-start min-w-[120px]">{primaryLabel}</th>
                <th className="p-2.5 text-center min-w-[180px]">المواصفات</th>
                <th className="p-2.5 text-start min-w-[180px]">المحتويات / الملاحظات</th>
                <th className="p-2.5 text-center w-12">حذف</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-xs">
              {(!editingShippingOrder.items || editingShippingOrder.items.length === 0) ? (
                <tr>
                  <td colSpan={7} className="p-8 text-center bg-slate-50/50">
                    <div className="max-w-xs mx-auto text-center space-y-2">
                      <AlertCircle className="w-8 h-8 text-amber-500 mx-auto" />
                      <div className="font-bold text-slate-700 text-sm">لا توجد بنود في أمر النقل حتى الآن</div>
                      <p className="text-slate-400 text-xs">
                        {editingShippingOrder._isCustomOrder
                          ? 'انقر على زر "إضافة بند جديد" للبدء في كتابة وتعديل المواد المنقولة في الجدول.'
                          : 'انقر على زر "اختيار من منتجات المصنع" لإدراج المنتجات المباعة في الجدول.'}
                      </p>
                      {editingShippingOrder._isCustomOrder ? (
                        <button
                          type="button"
                          onClick={handleAddNewRow}
                          className="inline-flex items-center gap-1.5 px-4 py-2 bg-indigo-600 hover:bg-indigo-700 text-white rounded-lg text-xs font-bold shadow-sm transition-colors mt-2"
                        >
                          <Plus className="w-4 h-4" /> إضافة أول بند للجدول
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setShowAddProducts(true)}
                          className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-lg text-xs font-bold shadow-sm transition-colors mt-2"
                        >
                          <Truck className="w-4 h-4" /> اختيار منتج من المصنع
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ) : (
                editingShippingOrder.items.map((item, idx) => {
                  const isFactoryItem = Boolean(
                    item.workOrderId ||
                      workOrders.some((wo) =>
                        (wo.items || []).some(
                          (wi) => (wi.serialNumber || wi.sn)?.trim() === (item.serialNumber || item.sn)?.trim()
                        )
                      )
                  );
                  return (
                    <tr key={idx} className="hover:bg-slate-50/70 transition-colors">
                      <td className="p-2.5 text-center font-mono font-bold text-slate-500 bg-slate-50/50">{idx + 1}</td>
                      <td className="p-2">
                        <div className="space-y-1">
                          <input
                            type="text"
                            value={item.desc || item.name || ''}
                            onChange={(e) => handleItemChange(idx, 'desc', e.target.value)}
                            placeholder="وصف المنتج أو المادة..."
                            className="w-full p-2 text-xs border border-slate-200 rounded-md font-bold text-slate-800 bg-white outline-none focus:border-indigo-500 focus:ring-1 focus:ring-indigo-100"
                          />
                          {isFactoryItem && (
                            <div className="flex items-center gap-1 text-[10px] text-emerald-700 font-bold">
                              <span className="bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">🏭 منتج مصنع مباع</span>
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="p-2">
                        <input
                          type="text"
                          value={item.serialNumber || ''}
                          onChange={(e) => handleItemChange(idx, 'serialNumber', e.target.value)}
                          placeholder="SN-..."
                          className="w-full p-2 text-xs font-mono border border-slate-200 rounded-md text-slate-700 bg-white outline-none focus:border-indigo-500"
                        />
                      </td>
                      <td className="p-2">
                        <input
                          type="text"
                          value={item.chassis || ''}
                          onChange={(e) => handleItemChange(idx, 'chassis', e.target.value)}
                          placeholder={primaryLabel}
                          className="w-full p-2 text-xs border border-slate-200 rounded-md text-slate-700 bg-white outline-none focus:border-indigo-500"
                        />
                      </td>
                      <td className="p-2">
                        <div className="flex items-center justify-center gap-1">
                          <input
                            type="text"
                            placeholder={fieldLabel('length')}
                            title={fieldLabel('length')}
                            value={item.length || ''}
                            onChange={(e) => handleItemChange(idx, 'length', e.target.value)}
                            className="w-12 p-1.5 text-center text-xs border border-slate-200 rounded-md bg-white outline-none focus:border-indigo-500"
                          />
                          <span className="text-slate-400 font-bold">×</span>
                          <input
                            type="text"
                            placeholder={fieldLabel('width')}
                            title={fieldLabel('width')}
                            value={item.width || ''}
                            onChange={(e) => handleItemChange(idx, 'width', e.target.value)}
                            className="w-12 p-1.5 text-center text-xs border border-slate-200 rounded-md bg-white outline-none focus:border-indigo-500"
                          />
                          <span className="text-slate-400 font-bold">×</span>
                          <input
                            type="text"
                            placeholder={fieldLabel('height')}
                            title={fieldLabel('height')}
                            value={item.height || ''}
                            onChange={(e) => handleItemChange(idx, 'height', e.target.value)}
                            className="w-12 p-1.5 text-center text-xs border border-slate-200 rounded-md bg-white outline-none focus:border-indigo-500"
                          />
                        </div>
                      </td>
                      <td className="p-2">
                        <input
                          type="text"
                          value={item.contents || ''}
                          onChange={(e) => handleItemChange(idx, 'contents', e.target.value)}
                          placeholder="المحتويات، المرفقات، ملاحظات..."
                          className="w-full p-2 text-xs border border-slate-200 rounded-md text-slate-700 bg-white outline-none focus:border-indigo-500"
                        />
                      </td>
                      <td className="p-2 text-center">
                        <button
                          type="button"
                          onClick={() => handleDeleteProduct(idx)}
                          className="text-red-500 hover:text-red-700 hover:bg-red-50 p-1.5 rounded-lg transition-colors"
                          title="حذف هذا السطر من الجدول"
                        >
                          <Trash2 className="w-4 h-4 mx-auto" />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <div className="p-3 bg-slate-50 border-t border-slate-200 flex justify-between items-center flex-wrap gap-2">
          <div className="text-xs text-slate-500 font-medium">
            إجمالي البنود في الجدول: <strong className="text-slate-800">{editingShippingOrder.items?.length || 0}</strong> بند
          </div>
          <div className="flex items-center gap-2">
            {editingShippingOrder._isCustomOrder ? (
              <button
                type="button"
                onClick={handleAddNewRow}
                className="bg-indigo-600 hover:bg-indigo-700 text-white px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors shadow-2xs"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>+ إضافة سطر جديد للجدول</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => setShowAddProducts(true)}
                className="bg-emerald-600 hover:bg-emerald-700 text-white px-3.5 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors shadow-2xs"
              >
                <Truck className="w-3.5 h-3.5" />
                <span>+ إضافة منتج من المصنع</span>
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
