import React from 'react';
import { Truck, X, MapPin, Image as ImageIcon, Plus, Printer, Loader2 } from 'lucide-react';
import { resolveStorageAssetUrl } from '../../../api/storageApi';
import { DriverSelect } from '../../../components/ui/DriverSelect';
import type { Customer, WorkOrder } from '../../../types';
import type { ShippingAttachmentItem } from '../types';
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

  return (
    <div className="fixed inset-0 bg-slate-900/50 z-50 flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-4xl max-h-[90dvh] flex flex-col overflow-hidden">
        <div className="p-6 border-b border-slate-200 flex justify-between items-center bg-slate-50 rounded-t-xl">
          <h2 className="text-2xl font-bold text-slate-800 flex items-center gap-2">
            <Truck className="w-6 h-6 text-emerald-600" /> إنشاء أمر نقل وإيصال استلام
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-600"
          >
            <X className="w-6 h-6" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto flex-1">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-2">
                الزبون / الجهة المستلمة <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                list="wo-shipping-customers-list"
                className="w-full px-4 py-2 border border-slate-300 rounded-lg outline-none focus:border-emerald-500 font-medium"
                value={shippingCustomerName}
                onChange={e => setShippingCustomerName(e.target.value)}
                placeholder="اسم العميل أو الجهة المستلمة"
                required
              />
              <datalist id="wo-shipping-customers-list">
                {(customers || []).map(c => (
                  <option key={c.id || c.name} value={c.name} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-2">
                السائق / الناقل <span className="text-red-500">*</span>
              </label>
              <DriverSelect value={driverId} onChange={setDriverId} />
            </div>
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-2">
                الوجهة <span className="text-red-500">*</span>
              </label>
              <div className="relative">
                <MapPin className="absolute right-3 top-2.5 text-slate-400 w-5 h-5" />
                <input
                  type="text"
                  className="w-full pe-4 ps-10 py-2 border border-slate-300 rounded-lg outline-none focus:border-emerald-500 font-medium"
                  value={destination}
                  onChange={e => setDestination(e.target.value)}
                  placeholder="مثال: طرابلس - طريق الشط"
                  required
                />
              </div>
            </div>
          </div>

          <h3 className="font-bold text-lg mb-4 text-slate-800">
            المنتجات المحملة ({selectedItemsForInvoice.length})
          </h3>
          <div className="space-y-4">
            {workOrders
              .flatMap(wo => wo.items)
              .filter(item => selectedItemsForInvoice.includes(item.serialNumber))
              .map(item => (
                <div key={item.serialNumber} className="border border-slate-200 rounded-lg p-4 bg-slate-50">
                  <div className="flex flex-col gap-4">
                    <div className="flex justify-between items-start">
                      <div>
                        <div className="font-bold text-lg text-slate-800">{item.desc}</div>
                        <div className="text-sm text-slate-600">
                          S/N: <span className="font-mono font-bold">{item.serialNumber}</span>
                          <ProductSpecsInline item={item} exclude={['length', 'width', 'height']} valueClassName="" className="ms-1" />
                        </div>
                      </div>
                    </div>
                    <div className="w-full">
                      <label className="block text-sm font-bold text-slate-700 mb-2">
                        المرفقات والمحتويات الداخلية (أثاث، معدات...)
                      </label>
                      <textarea
                        className="w-full p-3 border border-slate-300 rounded-lg outline-none text-sm focus:border-emerald-500"
                        rows={2}
                        placeholder="مثال: 3 كراسي، 1 طاولة، 1 مكيف"
                        value={shippingContents[item.serialNumber] || ''}
                        onChange={e =>
                          setShippingContents(prev => ({ ...prev, [item.serialNumber]: e.target.value }))
                        }
                      />
                    </div>
                  </div>
                </div>
              ))}
          </div>

          {/* Shipping Attachments Section */}
          <div className="mt-6 bg-slate-50 p-4 rounded-xl border border-slate-200">
            <div className="flex justify-between items-center mb-3 border-b border-slate-200 pb-2">
              <div className="flex items-center gap-2">
                <ImageIcon className="w-5 h-5 text-emerald-600" />
                <h4 className="font-bold text-slate-800 text-sm">
                  مرفقات وصور أمر النقل ({shippingAttachments.length})
                </h4>
              </div>
              <label className={`bg-emerald-50 text-emerald-700 hover:bg-emerald-100 border border-emerald-200 px-3 py-1.5 rounded-lg text-xs font-bold flex items-center gap-1.5 transition-colors shadow-sm ${isUploadingAttachments ? 'opacity-60 cursor-wait pointer-events-none' : 'cursor-pointer'}`}>
                {isUploadingAttachments ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />} {isUploadingAttachments ? 'جاري الرفع...' : 'إضافة صور'}
                <input
                  type="file"
                  className="hidden"
                  accept="image/png,image/jpeg,image/webp"
                  multiple
                  disabled={isUploadingAttachments}
                  onChange={handleShippingFileUpload}
                />
              </label>
            </div>

            {shippingAttachments.length === 0 ? (
              <div className="text-center py-6 border-2 border-dashed border-slate-200 rounded-lg text-slate-400 text-xs">
                لا توجد صور مرفقة بأمر النقل حالياً. يمكنك إرفاق صور للمنتجات المحملة، الشاحنة، أو إيصالات الاستلام.
              </div>
            ) : (
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
                {shippingAttachments.map((att, i) => (
                  <div
                    key={i}
                    className="group relative border border-slate-200 bg-white rounded-lg p-1.5 overflow-hidden shadow-sm hover:shadow transition-all"
                  >
                    <img
                      src={resolveStorageAssetUrl(att.data)}
                      crossOrigin="anonymous"
                      alt={att.name}
                      onClick={() => openGallery(shippingAttachments, i)}
                      className="w-full h-24 object-cover rounded cursor-pointer group-hover:scale-105 transition-transform duration-200"
                    />
                    <button
                      type="button"
                      onClick={() => removeShippingAttachment(i)}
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

        <div className="p-6 border-t border-slate-200 bg-slate-50 rounded-b-xl flex flex-col sm:flex-row justify-between items-center gap-4">
          <div>
            {shippingAttachments.length > 0 && (
              <label className="flex items-center gap-2 cursor-pointer font-bold text-xs text-slate-700 bg-white px-3.5 py-2 rounded-lg border border-slate-300 hover:bg-slate-100 transition-colors shadow-sm">
                <input
                  type="checkbox"
                  checked={includeAttachmentsInPrint}
                  onChange={e => setIncludeAttachmentsInPrint(e.target.checked)}
                  className="rounded text-emerald-600 focus:ring-emerald-500 w-4 h-4 cursor-pointer"
                />
                <span>طباعة الصور مع أمر النقل ({shippingAttachments.length} صور)</span>
              </label>
            )}
          </div>
          <div className="flex gap-4">
            <button
              type="button"
              disabled={isSavingShipping}
              onClick={onClose}
              className="px-6 py-2 rounded-lg font-bold text-slate-600 hover:bg-slate-200 transition-colors disabled:opacity-50"
            >
              إلغاء
            </button>
            <button
              type="button"
              disabled={isSavingShipping}
              onClick={onConfirmShipping}
              className={`bg-emerald-600 text-white px-8 py-2 rounded-lg font-bold hover:bg-emerald-700 flex items-center gap-2 shadow-md transition-colors ${
                isSavingShipping ? 'opacity-60 cursor-not-allowed' : ''
              }`}
            >
              <Printer className="w-5 h-5" />
              {isSavingShipping ? 'جاري الحفظ والتسجيل...' : 'حفظ وطباعة أمر النقل'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
