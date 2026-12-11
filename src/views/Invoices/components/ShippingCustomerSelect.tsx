import React from 'react';
import { User, UserPlus, Check, X, Plus, Lock, PenLine } from 'lucide-react';
import { Input } from '../../../components/ui/Field';
import { Button, IconButton } from '../../../components/ui/Button';
import { Badge } from '../../../components/ui/Badge';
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
  const typedName = (editingShippingOrder.customerName || '').trim();

  const openDetailedForm = () => {
    setNewShippingCustomerForm({ name: typedName, phone: '', notes: '' });
    setNewShippingCustomerModalOpen(true);
    setShippingCustomerDropdownOpen(false);
  };

  return (
    <div className="relative flex flex-col gap-1.5" ref={shippingCustomerDropdownRef}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor="shipping-customer-input" className="text-sm font-medium text-ink flex items-center gap-1.5">
          <User className="w-4 h-4 text-ink-muted" aria-hidden="true" />
          الزبون / العميل
          <span className="text-danger-ink" aria-hidden="true">
            *
          </span>
        </label>
        {isLocked ? (
          <Badge tone="success">
            <Lock className="w-3 h-3" aria-hidden="true" />
            مقفل ومحدد بالمنتج المباع
          </Badge>
        ) : (
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              icon={UserPlus}
              onClick={openDetailedForm}
              title="إضافة عميل جديد وتعبئة بياناته بالسجل"
              className="min-h-0! py-0.5!"
            >
              إضافة زبون جديد
            </Button>
            <Badge tone="info">
              <PenLine className="w-3 h-3" aria-hidden="true" />
              أمر مخصص
            </Badge>
          </div>
        )}
      </div>

      <div className="relative">
        <Input
          id="shipping-customer-input"
          type="text"
          role="combobox"
          aria-expanded={shippingCustomerDropdownOpen && !isLocked}
          aria-controls="shipping-customer-listbox"
          aria-autocomplete="list"
          aria-describedby="shipping-customer-hint"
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
          onKeyDown={(e) => {
            // Escape closes the list first; the dialog around it stays open.
            if (e.key === 'Escape' && shippingCustomerDropdownOpen) {
              e.stopPropagation();
              setShippingCustomerDropdownOpen(false);
            }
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
          className={`font-semibold ${isLocked ? '' : 'pl-28'}`}
        />

        {!isLocked && (
          <div className="absolute left-1.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
            {exactShippingCustomerMatch && (
              <Badge tone="success">
                <Check className="w-3 h-3" aria-hidden="true" /> مسجل
              </Badge>
            )}
            {editingShippingOrder.customerName && (
              <IconButton
                icon={X}
                label="مسح اسم الزبون"
                size="sm"
                variant="ghost"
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
              />
            )}
          </div>
        )}
      </div>

      {shippingCustomerSuccessMsg && (
        <p role="status" className="text-xs font-bold text-success-ink flex items-center gap-1">
          <Check className="w-3.5 h-3.5" aria-hidden="true" /> {shippingCustomerSuccessMsg}
        </p>
      )}

      <p id="shipping-customer-hint" className="text-xs text-ink-muted">
        {isLocked
          ? editingShippingOrder.customerName
            ? `الزبون محدد تلقائياً ومقفل بناءً على بيانات بيع المنتج (${editingShippingOrder.customerName}).`
            : 'اختر منتجاً مباعاً من القائمة بالأسفل ليتم تحديد وقفل اسم الزبون تلقائياً.'
          : 'أمر نقل مخصص: يتيح لك اختيار زبون مسجل أو كتابة اسم زبون جديد وإضافته فوراً.'}
      </p>

      {shippingCustomerDropdownOpen && !isLocked && (
        <div className="absolute z-50 inset-x-0 top-full mt-1 bg-surface-card border border-border-subtle rounded-card shadow-overlay overflow-hidden">
          {typedName && !exactShippingCustomerMatch && (
            <div className="p-2 bg-brand-soft border-b border-border-subtle flex items-center justify-between gap-2">
              <button
                type="button"
                onClick={() => handleQuickAddShippingCustomer(typedName)}
                className="flex items-center gap-2 flex-1 min-w-0 text-start rounded-control p-1 hover:bg-surface-card/60 focus-visible:outline-2 focus-visible:outline-brand-primary"
              >
                <span className="w-7 h-7 rounded-control bg-brand-primary text-white flex items-center justify-center shrink-0">
                  <Plus className="w-4 h-4" aria-hidden="true" />
                </span>
                <span className="text-sm min-w-0">
                  <span className="text-brand-ink">إضافة سريعة: </span>
                  <span className="font-bold text-ink">&quot;{typedName}&quot;</span>
                  <span className="block text-xs text-ink-muted">حفظ مباشرة في قائمة العملاء وتحديده لهذا الأمر</span>
                </span>
              </button>
              <Button
                variant="secondary"
                size="sm"
                icon={UserPlus}
                onClick={openDetailedForm}
                title="إضافة الزبون مع رقم الهاتف والملاحظات"
              >
                تفاصيل
              </Button>
            </div>
          )}

          <ul
            id="shipping-customer-listbox"
            role="listbox"
            aria-label="العملاء"
            className="max-h-60 overflow-y-auto divide-y divide-border-subtle"
          >
            {filteredShippingCustomers.length > 0 ? (
              filteredShippingCustomers.map((c) => {
                const isSelected = typedName.toLowerCase() === (c.name || '').trim().toLowerCase();
                return (
                  <li key={c.id} role="option" aria-selected={isSelected}>
                    <button
                      type="button"
                      onClick={() => handleSelectShippingCustomer(c.name)}
                      className={`w-full p-2.5 flex items-center justify-between gap-2 text-start transition-colors hover:bg-surface-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-primary ${
                        isSelected ? 'bg-brand-soft' : ''
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <span
                          className={`w-7 h-7 rounded-control flex items-center justify-center shrink-0 ${
                            isSelected ? 'bg-brand-primary text-white' : 'bg-surface-muted text-ink-muted'
                          }`}
                        >
                          <User className="w-3.5 h-3.5" aria-hidden="true" />
                        </span>
                        <span className="min-w-0">
                          <span className="text-sm font-bold text-ink flex items-center gap-1.5">
                            {c.name}
                            {isSelected && <Check className="w-3.5 h-3.5 text-brand-ink" aria-hidden="true" />}
                          </span>
                          {c.notes && <span className="block text-xs text-ink-muted mt-0.5">{c.notes}</span>}
                        </span>
                      </span>
                      {c.phone && (
                        <span dir="ltr" className="text-xs font-mono text-ink-muted tabular-nums shrink-0">
                          {c.phone}
                        </span>
                      )}
                    </button>
                  </li>
                );
              })
            ) : (
              <li className="p-4 text-center text-xs text-ink-muted">
                لا يوجد عميل مطابق للبحث. انقر على الإضافة السريعة أعلاه لإضافته كعميل جديد.
              </li>
            )}
          </ul>

          <div className="p-1.5 bg-surface-muted border-t border-border-subtle">
            <Button variant="ghost" size="sm" icon={UserPlus} onClick={openDetailedForm}>
              إضافة زبون جديد مع بيانات تفصيلية (هاتف، ملاحظات...)
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};
