import React from 'react';
import { User, UserPlus, Check, X, Plus } from 'lucide-react';
import type { ShippingOrder } from '../types';
import type { useShippingCustomerSelect } from '../hooks/useShippingCustomerSelect';

export interface ShippingCustomerSelectProps {
  editingShippingOrder: ShippingOrder;
  setEditingShippingOrder: React.Dispatch<React.SetStateAction<ShippingOrder | null>>;
  hasFactoryProductsInOrder: boolean;
  formatShippingOrderId: (id: string, customerName: string, dateStr?: string) => string;
  customerSelect: ReturnType<typeof useShippingCustomerSelect>;
}

export const ShippingCustomerSelect: React.FC<ShippingCustomerSelectProps> = ({
  editingShippingOrder,
  setEditingShippingOrder,
  hasFactoryProductsInOrder,
  formatShippingOrderId,
  customerSelect,
}) => {
  const {
    shippingCustomerDropdownRef,
    shippingCustomerDropdownOpen,
    setShippingCustomerDropdownOpen,
    setNewShippingCustomerForm,
    setNewShippingCustomerModalOpen,
    exactShippingCustomerMatch,
    shippingCustomerSuccessMsg,
    filteredShippingCustomers,
    handleQuickAddShippingCustomer,
    handleSelectShippingCustomer,
  } = customerSelect;

  const isLocked = !editingShippingOrder._isCustomOrder || hasFactoryProductsInOrder;

  return (
    <div className="relative" ref={shippingCustomerDropdownRef}>
      <label className="block text-sm font-bold text-slate-700 mb-1.5 flex items-center justify-between">
        <span className="flex items-center gap-1.5">
          <User className="w-4 h-4 text-blue-600" />
          الزبون / العميل *
        </span>
        {isLocked ? (
          <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2 py-0.5 rounded-full flex items-center gap-1">
            🔒 مقفل ومحدد بالمنتج المباع
          </span>
        ) : (
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                setNewShippingCustomerForm({
                  name: (editingShippingOrder.customerName || '').trim(),
                  phone: '',
                  notes: '',
                });
                setNewShippingCustomerModalOpen(true);
                setShippingCustomerDropdownOpen(false);
              }}
              className="text-xs text-blue-600 hover:text-blue-800 font-bold flex items-center gap-1 transition-colors"
              title="إضافة عميل جديد وتعبئة بياناته بالسجل"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>+ إضافة زبون جديد</span>
            </button>
            <span className="text-[11px] font-bold text-blue-700 bg-blue-50 border border-blue-200 px-2 py-0.5 rounded-full">
              ✏️ أمر مخصص
            </span>
          </div>
        )}
      </label>

      <div className="relative">
        <input
          type="text"
          disabled={isLocked}
          readOnly={isLocked}
          value={editingShippingOrder.customerName || ''}
          onChange={(e) => {
            const val = e.target.value;
            const newId = formatShippingOrderId(editingShippingOrder.id, val, editingShippingOrder.date);
            setEditingShippingOrder({
              ...editingShippingOrder,
              id: newId,
              customerName: val,
              items: (editingShippingOrder.items || []).map((it) => ({ ...it, customerName: val })),
            });
            setShippingCustomerDropdownOpen(true);
          }}
          onFocus={() => {
            if (!isLocked) {
              setShippingCustomerDropdownOpen(true);
            }
          }}
          placeholder={
            isLocked
              ? editingShippingOrder.customerName || 'يحدد تلقائياً فور اختيار المنتج المباع...'
              : 'ابحث أو اختر أو اكتب اسم العميل...'
          }
          className={`w-full p-2.5 pe-14 border rounded-lg outline-none text-sm font-semibold transition-all ${
            isLocked
              ? 'bg-slate-100 text-slate-800 border-slate-300 cursor-not-allowed select-none'
              : 'bg-white text-slate-800 border-blue-400 focus:ring-2 focus:ring-blue-100'
          }`}
        />

        <div className="absolute left-3 top-1/2 -translate-y-1/2 flex items-center gap-1.5 text-slate-400">
          {!isLocked && exactShippingCustomerMatch && (
            <span className="flex items-center gap-1 text-[10px] font-bold text-emerald-700 bg-emerald-50 px-1.5 py-0.5 rounded border border-emerald-200">
              <Check className="w-3 h-3 text-emerald-600" /> مسجل
            </span>
          )}
          {!isLocked && editingShippingOrder.customerName && (
            <button
              type="button"
              onClick={() => {
                const newId = formatShippingOrderId(editingShippingOrder.id, '', editingShippingOrder.date);
                setEditingShippingOrder({
                  ...editingShippingOrder,
                  id: newId,
                  customerName: '',
                  items: (editingShippingOrder.items || []).map((it) => ({ ...it, customerName: '' })),
                });
                setShippingCustomerDropdownOpen(true);
              }}
              className="hover:text-slate-600 p-0.5"
              title="مسح"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {shippingCustomerSuccessMsg && (
        <div className="mt-1 text-xs font-bold text-emerald-600 flex items-center gap-1">
          <Check className="w-3.5 h-3.5" /> {shippingCustomerSuccessMsg}
        </div>
      )}

      {isLocked ? (
        <p className="text-[11px] text-slate-500 mt-1">
          {editingShippingOrder.customerName
            ? `الزبون محدد تلقائياً ومقفل بناءً على بيانات بيع المنتج (${editingShippingOrder.customerName}).`
            : 'اختر منتجاً مباعاً من القائمة بالأسفل ليتم تحديد وقفل اسم الزبون تلقائياً.'}
        </p>
      ) : (
        <p className="text-[11px] text-blue-600 mt-1">
          أمر نقل مخصص: يتيح لك اختيار زبون مسجل أو كتابة اسم زبون جديد وإضافته فوراً.
        </p>
      )}

      {shippingCustomerDropdownOpen && !isLocked && (
        <div className="absolute z-50 left-0 right-0 top-full mt-1 bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden animate-in fade-in zoom-in-95">
          {(editingShippingOrder.customerName || '').trim() && !exactShippingCustomerMatch && (
            <div className="p-2.5 bg-emerald-50 hover:bg-emerald-100/80 border-b border-emerald-200 text-emerald-900 flex items-center justify-between gap-3 transition-colors">
              <div
                className="flex items-center gap-2 flex-1 cursor-pointer"
                onClick={() => handleQuickAddShippingCustomer((editingShippingOrder.customerName || '').trim())}
              >
                <div className="w-7 h-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-2xs">
                  <Plus className="w-4 h-4" />
                </div>
                <div className="text-xs sm:text-sm">
                  <span className="font-medium text-emerald-800">إضافة سريعة: </span>
                  <span className="font-black text-emerald-900">
                    &quot;{(editingShippingOrder.customerName || '').trim()}&quot;
                  </span>
                  <span className="text-[11px] text-emerald-700 block font-normal">
                    حفظ مباشرة في قائمة العملاء وتحديده لهذا الأمر
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setNewShippingCustomerForm({
                    name: (editingShippingOrder.customerName || '').trim(),
                    phone: '',
                    notes: '',
                  });
                  setNewShippingCustomerModalOpen(true);
                  setShippingCustomerDropdownOpen(false);
                }}
                className="text-xs font-bold bg-white text-emerald-800 border border-emerald-300 hover:bg-emerald-600 hover:text-white px-3 py-1.5 rounded-lg shadow-2xs transition-all shrink-0 flex items-center gap-1"
                title="إضافة الزبون مع رقم الهاتف والملاحظات"
              >
                <UserPlus className="w-3.5 h-3.5" />
                <span>+ تفاصيل</span>
              </button>
            </div>
          )}

          <div className="max-h-60 overflow-y-auto divide-y divide-slate-100">
            {filteredShippingCustomers.length > 0 ? (
              filteredShippingCustomers.map((c) => {
                const isSelected =
                  (editingShippingOrder.customerName || '').trim().toLowerCase() ===
                  (c.name || '').trim().toLowerCase();
                return (
                  <div
                    key={c.id}
                    className={`p-2.5 cursor-pointer hover:bg-blue-50/70 flex items-center justify-between transition-colors ${
                      isSelected ? 'bg-blue-50/90 text-blue-900 font-bold' : 'text-slate-800'
                    }`}
                    onClick={() => handleSelectShippingCustomer(c.name)}
                  >
                    <div className="flex items-center gap-2.5">
                      <div
                        className={`w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold ${
                          isSelected ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        <User className="w-3.5 h-3.5" />
                      </div>
                      <div>
                        <div className="text-xs sm:text-sm font-bold flex items-center gap-2">
                          <span>{c.name}</span>
                          {isSelected && <Check className="w-3.5 h-3.5 text-blue-600" />}
                        </div>
                        {c.notes && <div className="text-[11px] text-slate-400 mt-0.5">{c.notes}</div>}
                      </div>
                    </div>
                    {c.phone && (
                      <span className="text-xs font-mono text-slate-500 bg-slate-100 px-2 py-0.5 rounded dir-ltr">
                        {c.phone}
                      </span>
                    )}
                  </div>
                );
              })
            ) : (
              <div className="p-4 text-center text-xs text-slate-400">
                لا يوجد عميل مطابق للبحث. انقر على الإضافة السريعة أعلاه لإضافته كعميل جديد.
              </div>
            )}
          </div>

          <div className="p-2 bg-slate-50 border-t border-slate-200 flex justify-between items-center text-xs">
            <button
              type="button"
              onClick={() => {
                setNewShippingCustomerForm({
                  name: (editingShippingOrder.customerName || '').trim(),
                  phone: '',
                  notes: '',
                });
                setNewShippingCustomerModalOpen(true);
                setShippingCustomerDropdownOpen(false);
              }}
              className="text-blue-600 hover:text-blue-800 font-bold flex items-center gap-1"
            >
              <UserPlus className="w-3.5 h-3.5" />
              <span>إضافة زبون جديد مع بيانات تفصيلية (هاتف، ملاحظات...)</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
