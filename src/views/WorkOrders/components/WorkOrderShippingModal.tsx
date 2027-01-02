import React from 'react';
import { Truck, X, MapPin, Image as ImageIcon, Plus, Printer, Loader2 } from 'lucide-react';
import { Modal } from '../../../components/ui/Modal';
import { Button, IconButton } from '../../../components/ui/Button';
import { Field, Input, Textarea } from '../../../components/ui/Field';
import { buttonClasses } from '../../../components/ui/uiClasses';
import { resolveStorageAssetUrl } from '../../../api/storageApi';
import { DriverSelect } from '../../../components/ui/DriverSelect';
import type { Customer, WorkOrder, WorkOrderItem } from '../../../types';
import type { ShippingAttachmentItem } from '../types';
import { isBatchLine } from '../../../config/productionBatch';
import { ProductSpecsInline } from '../../../components/ui/ProductSpecsInline';

interface WorkOrderShippingModalProps {
  isOpen: boolean;
  onClose: () => void;
  shippingCustomerName: string;
  setShippingCustomerName: (name: string) => void;
  driverId: string;
  setDriverId: (id: string) => void;
  destination: string;
  setDestination: (dest: string) => void;
  shippingContents: Record<string, string>;
  setShippingContents: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  /** Batch lines: pieces to load, as typed, and the most that can be. */
  shippingQty: Record<string, string>;
  setShippingQty: React.Dispatch<React.SetStateAction<Record<string, string>>>;
  shippableQtyOf: (item: WorkOrderItem) => number;
  buyersNote: (item: WorkOrderItem) => string | undefined;
  shippingAttachments: ShippingAttachmentItem[];
  handleShippingFileUpload: (e: React.ChangeEvent<HTMLInputElement>) => void;
  removeShippingAttachment: (index: number) => void;
  openGallery: (images: ShippingAttachmentItem[], index: number) => void;
  includeAttachmentsInPrint: boolean;
  setIncludeAttachmentsInPrint: (inc: boolean) => void;
  isSavingShipping: boolean;
  isUploadingAttachments?: boolean;
  onConfirmShipping: () => void;
  selectedItemsForInvoice: string[];
  workOrders: WorkOrder[];
  customers: Customer[];
}

export const WorkOrderShippingModal: React.FC<WorkOrderShippingModalProps> = ({
  isOpen,
  onClose,
  shippingCustomerName,
  setShippingCustomerName,
  driverId,
  setDriverId,
  destination,
  setDestination,
  shippingContents,
  setShippingContents,
  shippingQty,
  setShippingQty,
  shippableQtyOf,
  buyersNote,
  shippingAttachments,
  handleShippingFileUpload,
  removeShippingAttachment,
  openGallery,
  includeAttachmentsInPrint,
  setIncludeAttachmentsInPrint,
  isSavingShipping,
  onConfirmShipping,
  isUploadingAttachments = false,
  selectedItemsForInvoice,
  workOrders,
  customers,
}) => {
  if (!isOpen) return null;

  const loadedItems = workOrders
    .flatMap((wo) => wo.items)
    .filter((item) => selectedItemsForInvoice.includes(item.serialNumber));

  return (
    <Modal
      isOpen
      onClose={() => {
        if (!isSavingShipping) onClose();
      }}
      size="xl"
      closeOnBackdrop={false}
      title={
        <span className="flex items-center gap-2">
          <Truck className="w-5 h-5 text-brand-ink" aria-hidden="true" />
          إنشاء أمر نقل وإيصال استلام
        </span>
      }
      footer={
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 w-full">
          <div>
            {shippingAttachments.length > 0 && (
              <label className="flex items-center gap-2 cursor-pointer text-sm text-ink">
                <input
                  type="checkbox"
                  checked={includeAttachmentsInPrint}
                  onChange={(e) => setIncludeAttachmentsInPrint(e.target.checked)}
                  className="w-4 h-4 accent-brand-primary cursor-pointer"
                />
                طباعة الصور مع أمر النقل ({shippingAttachments.length} صور)
              </label>
            )}
          </div>
          <div className="flex items-center gap-2 justify-end">
            <Button variant="ghost" disabled={isSavingShipping} onClick={onClose}>
              إلغاء
            </Button>
            <Button icon={Printer} loading={isSavingShipping} onClick={onConfirmShipping}>
              {isSavingShipping ? 'جاري الحفظ والتسجيل...' : 'حفظ وطباعة أمر النقل'}
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-6">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <Field label="الزبون / الجهة المستلمة" required>
            {({ id }) => (
              <>
                <Input
                  id={id}
                  data-autofocus
                  type="text"
                  list="wo-shipping-customers-list"
                  value={shippingCustomerName}
                  onChange={(e) => setShippingCustomerName(e.target.value)}
                  placeholder="اسم العميل أو الجهة المستلمة"
                  required
                />
                <datalist id="wo-shipping-customers-list">
                  {(customers || []).map((c) => (
                    <option key={c.id || c.name} value={c.name} />
                  ))}
                </datalist>
              </>
            )}
          </Field>
          <div className="flex flex-col gap-1.5">
            <span className="text-sm font-medium text-ink">
              السائق / الناقل
              <span className="text-danger-ink ms-0.5" aria-hidden="true">
                *
              </span>
            </span>
            <DriverSelect value={driverId} onChange={setDriverId} />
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
                  className="ps-9"
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  placeholder="مثال: طرابلس - طريق الشط"
                  required
                />
              </div>
            )}
          </Field>
        </div>

        <section className="space-y-3">
          <h3 className="font-bold text-base text-ink">المنتجات المحملة ({selectedItemsForInvoice.length})</h3>
          <ul className="space-y-3">
            {loadedItems.map((item) => (
              <li
                key={item.serialNumber}
                className="border border-border-subtle rounded-control p-4 bg-surface-muted space-y-3"
              >
                <div>
                  <p className="font-bold text-ink">{item.desc}</p>
                  <p className="text-sm text-ink-muted">
                    S/N: <bdi className="font-mono font-bold">{item.serialNumber}</bdi>
                    <ProductSpecsInline
                      item={item}
                      exclude={['length', 'width', 'height']}
                      valueClassName=""
                      className="ms-1"
                    />
                  </p>
                </div>
                {isBatchLine(item) && (
                  <Field label={`الكمية المنقولة (المتاح ${shippableQtyOf(item)})`} hint={buyersNote(item)}>
                    {({ id }) => (
                      <Input
                        id={id}
                        type="number"
                        min={1}
                        max={shippableQtyOf(item)}
                        step={1}
                        dir="ltr"
                        className="w-32 text-center font-bold tabular-nums"
                        value={shippingQty[item.serialNumber] ?? String(shippableQtyOf(item))}
                        onChange={(e) => setShippingQty((prev) => ({ ...prev, [item.serialNumber]: e.target.value }))}
                      />
                    )}
                  </Field>
                )}
                <Field label="المرفقات والمحتويات الداخلية (أثاث، معدات...)">
                  {({ id }) => (
                    <Textarea
                      id={id}
                      rows={2}
                      placeholder="مثال: 3 كراسي، 1 طاولة، 1 مكيف"
                      value={shippingContents[item.serialNumber] || ''}
                      onChange={(e) =>
                        setShippingContents((prev) => ({ ...prev, [item.serialNumber]: e.target.value }))
                      }
                    />
                  )}
                </Field>
              </li>
            ))}
          </ul>
        </section>

        <section className="bg-surface-muted p-4 rounded-control space-y-3">
          <div className="flex flex-wrap justify-between items-center gap-2">
            <h3 className="flex items-center gap-2 font-bold text-ink text-sm">
              <ImageIcon className="w-5 h-5 text-brand-ink" aria-hidden="true" />
              مرفقات وصور أمر النقل ({shippingAttachments.length})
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
                onChange={handleShippingFileUpload}
              />
            </label>
          </div>

          {shippingAttachments.length === 0 ? (
            <p className="text-center py-6 border-2 border-dashed border-border-subtle rounded-control text-ink-muted text-xs">
              لا توجد صور مرفقة بأمر النقل حالياً. يمكنك إرفاق صور للمنتجات المحملة، الشاحنة، أو إيصالات الاستلام.
            </p>
          ) : (
            <ul className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
              {shippingAttachments.map((att, i) => (
                <li key={i} className="relative border border-border-subtle bg-surface-card rounded-control p-1.5">
                  <button
                    type="button"
                    onClick={() => openGallery(shippingAttachments, i)}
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
                    onClick={() => removeShippingAttachment(i)}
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
