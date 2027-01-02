import React from 'react';
import { Truck, X, Package, MapPin, Save, Image as ImageIcon, Plus, Loader2, Lock, PenLine } from 'lucide-react';
import { Modal } from '../../../components/ui/Modal';
import { Button, IconButton } from '../../../components/ui/Button';
import { Badge } from '../../../components/ui/Badge';
import { Field, Input } from '../../../components/ui/Field';
import { buttonClasses } from '../../../components/ui/uiClasses';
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
import { toDateInputValue } from '../../../utils/localDate';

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
  handleItemChange: (index: number, field: keyof ShippingOrderItem, value: string | number | undefined) => void;
  handleDeleteProduct: (index: number) => void;
  openGallery: (
    images: Array<{ name: string; type: string; data?: string; size?: number }>,
    startIndex?: number,
    title?: string,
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

  const order = editingShippingOrder;
  const isCustom = Boolean(order._isCustomOrder);
  const attachments = order.attachments || [];
  const displayId = formatShippingOrderId(order.id, order.customerName, order.date) || order.id;
  const close = () => setEditingShippingOrder(null);
  const modeButton = (active: boolean) =>
    `px-3 py-1.5 rounded-control text-xs font-bold transition-colors flex items-center gap-1.5 focus-visible:outline-2 focus-visible:outline-brand-primary ${
      active ? 'bg-brand-primary text-white shadow-card' : 'text-ink-muted hover:text-ink hover:bg-surface-muted'
    }`;

  return (
    <Modal
      isOpen
      onClose={close}
      size="full"
      closeOnBackdrop={false}
      title={
        <span className="flex flex-wrap items-center gap-2">
          <Truck className="w-5 h-5 text-brand-ink" aria-hidden="true" />
          {order._isNew ? 'إنشاء أمر نقل جديد وإيصال استلام' : 'تعديل أمر النقل'}
          <Badge tone="neutral" className="font-mono">
            <bdi>{displayId}</bdi>
          </Badge>
        </span>
      }
      description={
        order._isNew
          ? 'تحديد بيانات السائق، الوجهة، وتحميل المنتجات المنقولة'
          : 'تعديل بيانات السائق، الوجهة، ومحتويات أو قائمة المنتجات المنقولة'
      }
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3 w-full">
          <p className="text-xs text-ink-muted">{order.items?.length || 0} منتج محمل في هذا الأمر</p>
          <div className="flex items-center gap-2">
            <Button variant="secondary" onClick={close}>
              إلغاء
            </Button>
            <Button icon={Save} loading={isSavingShipping} onClick={handleSaveShippingOrder}>
              {isSavingShipping ? 'جاري الحفظ...' : order._isNew ? 'حفظ أمر النقل' : 'حفظ التعديلات'}
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-6">
        <div className="bg-surface-muted p-3 rounded-control flex flex-col lg:flex-row justify-between lg:items-center gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <span id="shipping-mode-label" className="text-xs font-bold text-ink shrink-0">
              نوع أمر النقل:
            </span>
            <div
              role="group"
              aria-labelledby="shipping-mode-label"
              className="inline-flex flex-wrap bg-surface-card p-1 rounded-control border border-border-subtle"
            >
              <button
                type="button"
                aria-pressed={!isCustom}
                onClick={handleSwitchToFactoryMode}
                className={modeButton(!isCustom)}
              >
                <Truck className="w-3.5 h-3.5" aria-hidden="true" />
                منتجات المصنع المباعة (افتراضي)
              </button>
              <button
                type="button"
                aria-pressed={isCustom}
                onClick={handleSwitchToCustomMode}
                className={modeButton(isCustom)}
              >
                <Package className="w-3.5 h-3.5" aria-hidden="true" />
                أمر نقل مخصص / يدوي
              </button>
            </div>
          </div>
          {!isCustom ? (
            <Badge tone="success" className="whitespace-normal! self-start lg:self-auto">
              <Lock className="w-3 h-3 shrink-0" aria-hidden="true" />
              اسم العميل مقفل ومحدد تلقائياً من بيانات بيع المنتج
            </Badge>
          ) : (
            <Badge tone="info" className="whitespace-normal! self-start lg:self-auto">
              <PenLine className="w-3 h-3 shrink-0" aria-hidden="true" />
              أمر مخصص: يمكنك تحديد اسم العميل وتعديل الجدول مباشرة
            </Badge>
          )}
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 bg-surface-muted p-4 rounded-control">
          <div className="relative z-30 flex flex-col gap-1.5">
            <span className="text-sm font-medium text-ink flex items-center gap-1.5">
              <Truck className="w-4 h-4 text-ink-muted" aria-hidden="true" /> الناقل / السائق
              <span className="text-danger-ink" aria-hidden="true">
                *
              </span>
            </span>
            <DriverSelect
              value={order.driver?.id || order.driverId}
              onChange={(id, picked) => {
                const driver = picked ?? drivers.find((d) => d.id === id);
                setEditingShippingOrder({
                  ...order,
                  driver,
                  driverName: driver?.name,
                  driverId: id,
                });
              }}
            />
          </div>

          <Field label="الوجهة" required>
            {({ id }) => (
              <div className="relative">
                <MapPin
                  className="absolute start-3 top-1/2 -translate-y-1/2 text-ink-muted w-4 h-4 pointer-events-none"
                  aria-hidden="true"
                />
                <Input
                  id={id}
                  type="text"
                  value={order.destination || ''}
                  onChange={(e) => setEditingShippingOrder({ ...order, destination: e.target.value })}
                  placeholder="مثال: طرابلس - طريق الشط"
                  className="ps-9 font-semibold"
                />
              </div>
            )}
          </Field>

          <ShippingCustomerSelect
            editingShippingOrder={order}
            setEditingShippingOrder={setEditingShippingOrder}
            hasFactoryProductsInOrder={hasFactoryProductsInOrder}
            formatShippingOrderId={formatShippingOrderId}
            customerSelect={customerSelect}
          />

          <Field label="تاريخ أمر النقل">
            {({ id }) => (
              <Input
                id={id}
                type="date"
                value={toDateInputValue(order.date)}
                onChange={(e) => {
                  if (!e.target.value) return;
                  setEditingShippingOrder({ ...order, date: new Date(e.target.value).toISOString() });
                }}
              />
            )}
          </Field>

          <ShippingOrderIssuerSection
            editingShippingOrder={order}
            setEditingShippingOrder={setEditingShippingOrder}
            users={users}
          />
        </div>

        <ShippingOrderItemsTable
          editingShippingOrder={order}
          workOrders={workOrders}
          factoryProducts={factoryProducts}
          handleAddNewRow={handleAddNewRow}
          handleItemChange={handleItemChange}
          handleDeleteProduct={handleDeleteProduct}
        />

        <section className="bg-surface-muted p-4 rounded-control space-y-3">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h3 className="flex items-center gap-2 font-bold text-ink text-sm">
              <ImageIcon className="w-5 h-5 text-brand-ink" aria-hidden="true" />
              مرفقات وصور أمر النقل
              <Badge tone="brand">{attachments.length}</Badge>
            </h3>
            <label
              className={`${buttonClasses({ variant: 'secondary', size: 'sm' })} focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-brand-primary ${
                isUploadingAttachments ? 'opacity-60 cursor-wait pointer-events-none' : 'cursor-pointer'
              }`}
            >
              {isUploadingAttachments ? (
                <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
              ) : (
                <Plus className="w-4 h-4" aria-hidden="true" />
              )}
              {isUploadingAttachments ? 'جاري الرفع...' : 'إضافة صور'}
              <input
                type="file"
                className="sr-only"
                accept="image/png,image/jpeg,image/webp"
                multiple
                disabled={isUploadingAttachments}
                onChange={handleShippingOrderFileUpload}
              />
            </label>
          </div>

          {attachments.length === 0 ? (
            <p className="text-center py-6 border-2 border-dashed border-border-subtle rounded-control text-ink-muted text-xs">
              لا توجد صور مرفقة بأمر النقل حالياً. يمكنك إرفاق صور للمنتجات المحملة، الشاحنة، أو إيصالات الاستلام.
            </p>
          ) : (
            <ul className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {attachments.map((att, i) => (
                <li key={i} className="relative border border-border-subtle bg-surface-card rounded-control p-1.5">
                  <button
                    type="button"
                    onClick={() => openGallery(attachments, i, `مرفقات أمر النقل ${order.id}`)}
                    className="block w-full rounded overflow-hidden focus-visible:outline-2 focus-visible:outline-brand-primary"
                    aria-label={`عرض ${att.name}`}
                  >
                    <img
                      src={resolveStorageAssetUrl(att.data)}
                      crossOrigin="anonymous"
                      alt=""
                      className="w-full h-24 object-cover"
                    />
                  </button>
                  <IconButton
                    icon={X}
                    label={`حذف الصورة ${att.name}`}
                    size="sm"
                    variant="danger"
                    onClick={() => removeShippingOrderAttachment(i)}
                    className="absolute top-2 left-2"
                  />
                  <p className="text-xs text-ink-muted truncate mt-1 text-center px-1">{att.name}</p>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>
    </Modal>
  );
};
