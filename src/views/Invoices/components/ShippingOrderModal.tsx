import React from 'react';
import { Truck, X, Package, MapPin, Calendar, Save, Image as ImageIcon, Plus, Loader2 } from 'lucide-react';
import { resolveStorageAssetUrl } from '../../../api/storageApi';
import { DriverSelect } from '../../../components/ui/DriverSelect';
import { ShippingCustomerSelect } from './ShippingCustomerSelect';
import { ShippingOrderItemsTable } from './ShippingOrderItemsTable';
import { ShippingOrderIssuerSection } from './ShippingOrderIssuerSection';
import { formatShippingOrderId } from '../services/shippingOrderService';
import type { ShippingOrder, ShippingOrderItem, ShippingOrderDriver, AppUser, WorkOrder } from '../types';
import type { useShippingCustomerSelect } from '../hooks/useShippingCustomerSelect';
import type { useFactoryProducts } from '../hooks/useFactoryProducts';
import { useConfirm } from '../../../context/ConfirmContext';

export interface ShippingOrderModalProps {
  editingShippingOrder: ShippingOrder;
  setEditingShippingOrder: React.Dispatch<React.SetStateAction<ShippingOrder | null>>;
  isSavingShipping: boolean;
  isUploadingAttachments?: boolean;
  drivers: ShippingOrderDriver[];
  users: AppUser[];
  workOrders: WorkOrder[];
  handleSaveShippingOrder: () => void;
  handleShippingOrderFileUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  removeShippingOrderAttachment: (index: number) => void;
  handleAddNewRow: () => void;
  handleItemChange: (index: number, field: keyof ShippingOrderItem, value: string) => void;
  handleDeleteProduct: (index: number) => void;
  openGallery: (
    images: Array<{ name: string; type: string; data?: string; size?: number }>,
    startIndex?: number,
    title?: string
  ) => void;
  customerSelect: ReturnType<typeof useShippingCustomerSelect>;
  factoryProducts: ReturnType<typeof useFactoryProducts>;
}

export const ShippingOrderModal: React.FC<ShippingOrderModalProps> = ({
  editingShippingOrder,
  setEditingShippingOrder,
  isSavingShipping,
  isUploadingAttachments = false,
  drivers,
  users,
  workOrders,
  handleSaveShippingOrder,
  handleShippingOrderFileUpload,
  removeShippingOrderAttachment,
  handleAddNewRow,
  handleItemChange,
  handleDeleteProduct,
  openGallery,
  customerSelect,
  factoryProducts,
}) => {
  const confirm = useConfirm();
  const { hasFactoryProductsInOrder, setShowAddProducts } = factoryProducts;

  const handleSwitchToFactoryMode = async () => {
    if (editingShippingOrder.items?.length > 0 && editingShippingOrder._isCustomOrder) {
      const ok = await confirm({
        title: 'التبديل إلى وضع منتجات المصنع',
        message: 'التحويل إلى وضع منتجات المصنع سيتطلب أن تكون المنتجات مباعة بالمصنع. هل تريد المتابعة؟',
        confirmLabel: 'متابعة',
        variant: 'primary',
      });
      if (!ok) return;
    }
    setEditingShippingOrder({ ...editingShippingOrder, _isCustomOrder: false });
    setShowAddProducts(true);
  };

  const handleSwitchToCustomMode = async () => {
    if (hasFactoryProductsInOrder) {
      const confirmed = await confirm({
        title: 'تحويل إلى أمر نقل مخصص',
        message: `⚠️ تنبيه أمني:\nأمر النقل يحتوي حالياً على منتجات مباعة من المصنع للعميل (${editingShippingOrder.customerName}).\n\nلا يمكن تحويل أمر النقل إلى "مخصص" مع الاحتفاظ بمنتجات المصنع المباعة لمنع تغيير اسم المشتري.\n\nهل ترغب في تفريغ منتجات المصنع من هذا الأمر والتحويل إلى أمر نقل مخصص؟`,
        confirmLabel: 'تفريغ وتحويل',
        variant: 'danger',
      });
      if (confirmed) {
        const newId = formatShippingOrderId(editingShippingOrder.id, '', editingShippingOrder.date);
        setEditingShippingOrder({
          ...editingShippingOrder,
          id: newId,
          _isCustomOrder: true,
          customerName: '',
          items: [
            {
              serialNumber: `SN-${Date.now().toString().slice(-6)}`,
              desc: '',
              chassis: '',
              length: '',
              width: '',
              height: '',
              contents: '',
              customerName: '',
            },
          ],
        });
        setShowAddProducts(false);
      }
      return;
    }
    const currentItems = editingShippingOrder.items || [];
    setEditingShippingOrder({
      ...editingShippingOrder,
      _isCustomOrder: true,
      items:
        currentItems.length === 0
          ? [
              {
                serialNumber: `SN-${Date.now().toString().slice(-6)}`,
                desc: '',
                chassis: '',
                length: '',
                width: '',
                height: '',
                contents: '',
                customerName: editingShippingOrder.customerName || '',
              },
            ]
          : currentItems,
    });
    setShowAddProducts(false);
  };

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-4xl lg:max-w-5xl xl:max-w-6xl max-h-[90dvh] overflow-hidden flex flex-col border border-slate-200">
        <div className="p-4 sm:px-6 border-b border-slate-200 flex justify-between items-center bg-slate-50/80 shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-emerald-100 text-emerald-700 rounded-lg">
              <Truck className="w-5 h-5" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-slate-800 flex items-center gap-2">
                {editingShippingOrder._isNew ? 'إنشاء أمر نقل جديد وإيصال استلام' : 'تعديل أمر النقل'}
                <span className="font-mono text-sm bg-white px-2 py-0.5 rounded border border-slate-200 text-slate-600">
                  {formatShippingOrderId(editingShippingOrder.id, editingShippingOrder.customerName, editingShippingOrder.date) || editingShippingOrder.id}
                </span>
              </h2>
              <p className="text-xs text-slate-500 font-medium mt-0.5">
                {editingShippingOrder._isNew ? 'تحديد بيانات السائق، الوجهة، وتحميل المنتجات المنقولة' : 'تعديل بيانات السائق، الوجهة، ومحتويات أو قائمة المنتجات المنقولة'}
              </p>
            </div>
          </div>
          <button onClick={() => setEditingShippingOrder(null)} className="p-2 hover:bg-slate-200 rounded-lg transition-colors text-slate-500 hover:text-slate-800">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 sm:p-6 space-y-6 text-start overflow-y-auto flex-1">
          <div className="bg-gradient-to-r from-slate-100 to-indigo-50/60 p-3 rounded-xl border border-slate-200 flex flex-col sm:flex-row justify-between sm:items-center gap-3">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-slate-700 shrink-0">نوع أمر النقل:</span>
              <div className="inline-flex bg-white p-1 rounded-lg border border-slate-200 shadow-sm">
                <button
                  type="button"
                  onClick={handleSwitchToFactoryMode}
                  className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all flex items-center gap-1.5 ${
                    !editingShippingOrder._isCustomOrder ? 'bg-emerald-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Truck className="w-3.5 h-3.5" />
                  <span>منتجات المصنع المباعة (افتراضي)</span>
                </button>
                <button
                  type="button"
                  onClick={handleSwitchToCustomMode}
                  className={`px-3 py-1.5 rounded-md text-xs font-bold transition-all flex items-center gap-1.5 ${
                    editingShippingOrder._isCustomOrder ? 'bg-blue-600 text-white shadow-sm' : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  <Package className="w-3.5 h-3.5" />
                  <span>أمر نقل مخصص / يدوي</span>
                </button>
              </div>
            </div>
            <div className="text-[11px] font-semibold text-slate-500">
              {!editingShippingOrder._isCustomOrder ? (
                <span className="text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                  🔒 اسم العميل مقفل ومحدد تلقائياً من بيانات بيع المنتج
                </span>
              ) : (
                <span className="text-blue-700 bg-blue-50 px-2 py-0.5 rounded border border-blue-200">
                  ✏️ أمر مخصص: يمكنك تحديد اسم العميل وتعديل الجدول مباشرة
                </span>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-slate-50 p-4 rounded-xl border border-slate-200">
            <div className="relative z-30">
              <label className="block text-sm font-bold text-slate-700 mb-1.5 flex items-center gap-1.5">
                <Truck className="w-4 h-4 text-emerald-600" /> الناقل / السائق *
              </label>
              <DriverSelect
                value={editingShippingOrder.driver?.id || editingShippingOrder.driverId}
                onChange={(id, picked) => {
                  const driver = picked ?? drivers.find((d) => d.id === id);
                  setEditingShippingOrder({
                    ...editingShippingOrder,
                    driver,
                    driverName: driver?.name,
                    driverId: id,
                  });
                }}
              />
            </div>

            <div>
              <label className="block text-sm font-bold text-slate-700 mb-1.5 flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-blue-600" /> الوجهة *
              </label>
              <input
                type="text"
                value={editingShippingOrder.destination || ''}
                onChange={(e) => setEditingShippingOrder({ ...editingShippingOrder, destination: e.target.value })}
                placeholder="مثال: طرابلس - طريق الشط"
                className="w-full p-2.5 border border-slate-300 rounded-lg bg-white outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 text-sm font-semibold"
              />
            </div>

            <ShippingCustomerSelect
              editingShippingOrder={editingShippingOrder}
              setEditingShippingOrder={setEditingShippingOrder}
              hasFactoryProductsInOrder={hasFactoryProductsInOrder}
              formatShippingOrderId={formatShippingOrderId}
              customerSelect={customerSelect}
            />

            <div>
              <label className="block text-sm font-bold text-slate-700 mb-1.5 flex items-center gap-1.5">
                <Calendar className="w-4 h-4 text-slate-500" /> تاريخ أمر النقل
              </label>
              <input
                type="date"
                value={editingShippingOrder.date ? new Date(editingShippingOrder.date).toISOString().split('T')[0] : ''}
                onChange={(e) => {
                  if (!e.target.value) return;
                  setEditingShippingOrder({ ...editingShippingOrder, date: new Date(e.target.value).toISOString() });
                }}
                className="w-full p-2.5 border border-slate-300 rounded-lg bg-white outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 text-sm"
              />
            </div>

            <ShippingOrderIssuerSection
              editingShippingOrder={editingShippingOrder}
              setEditingShippingOrder={setEditingShippingOrder}
              users={users}
            />
          </div>

          <ShippingOrderItemsTable
            editingShippingOrder={editingShippingOrder}
            workOrders={workOrders}
            factoryProducts={factoryProducts}
            handleAddNewRow={handleAddNewRow}
            handleItemChange={handleItemChange}
            handleDeleteProduct={handleDeleteProduct}
          />

          <div className="bg-slate-50 p-4 rounded-xl border border-slate-200">
            <div className="flex justify-between items-center mb-3 border-b border-slate-200 pb-2">
              <div className="flex items-center gap-2">
                <ImageIcon className="w-5 h-5 text-indigo-600" />
                <h3 className="font-bold text-slate-800 text-sm">مرفقات وصور أمر النقل</h3>
                <span className="bg-indigo-100 text-indigo-700 font-bold px-2 py-0.5 rounded-full text-xs">
                  {editingShippingOrder.attachments?.length || 0}
                </span>
              </div>
              <label className={`bg-white text-indigo-700 hover:bg-indigo-50 border border-indigo-200 px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors shadow-sm ${isUploadingAttachments ? 'opacity-60 cursor-wait pointer-events-none' : 'cursor-pointer'}`}>
                {isUploadingAttachments ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />} {isUploadingAttachments ? 'جاري الرفع...' : 'إضافة صور'}
                <input type="file" className="hidden" accept="image/png,image/jpeg,image/webp" multiple disabled={isUploadingAttachments} onChange={handleShippingOrderFileUpload} />
              </label>
            </div>

            {(!editingShippingOrder.attachments || editingShippingOrder.attachments.length === 0) ? (
              <div className="text-center py-6 border-2 border-dashed border-slate-200 rounded-lg text-slate-400 text-xs">
                لا توجد صور مرفقة بأمر النقل حالياً. يمكنك إرفاق صور للمنتجات المحملة، الشاحنة، أو إيصالات الاستلام.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {editingShippingOrder.attachments.map((att, i) => (
                  <div key={i} className="group relative border border-slate-200 bg-white rounded-lg p-1.5 overflow-hidden shadow-sm hover:shadow transition-all">
                    <img
                      src={resolveStorageAssetUrl(att.data)}
                      crossOrigin="anonymous"
                      alt={att.name}
                      onClick={() => openGallery(editingShippingOrder.attachments || [], i, `مرفقات أمر النقل ${editingShippingOrder.id}`)}
                      className="w-full h-24 object-cover rounded cursor-pointer group-hover:scale-105 transition-transform duration-200"
                    />
                    <button
                      type="button"
                      onClick={() => removeShippingOrderAttachment(i)}
                      className="absolute top-2 left-2 bg-red-600/90 text-white rounded-full p-1 opacity-0 group-hover:opacity-100 hover:bg-red-700 transition-all shadow-md z-10"
                      title="حذف الصورة"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                    <div className="text-[10px] text-slate-500 truncate mt-1 text-center font-medium px-1">
                      {att.name}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        <div className="p-4 border-t border-slate-200 bg-slate-50 flex gap-2 justify-between items-center shrink-0">
          <div className="text-xs text-slate-500 font-medium">
            {editingShippingOrder.items?.length || 0} منتج محمل في هذا الأمر
          </div>
          <div className="flex gap-2">
            <button
              onClick={() => setEditingShippingOrder(null)}
              className="px-5 py-2 rounded-lg font-bold text-slate-600 bg-white border border-slate-300 hover:bg-slate-100 text-sm transition-colors"
            >
              إلغاء
            </button>
            <button
              disabled={isSavingShipping}
              onClick={handleSaveShippingOrder}
              className="px-5 py-2 rounded-lg font-bold text-white bg-emerald-600 hover:bg-emerald-700 disabled:bg-emerald-800 disabled:opacity-75 shadow-md flex items-center gap-2 text-sm transition-colors"
            >
              <Save className="w-4 h-4" />
              <span>{isSavingShipping ? 'جاري الحفظ...' : (editingShippingOrder._isNew ? 'حفظ أمر النقل' : 'حفظ التعديلات')}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
