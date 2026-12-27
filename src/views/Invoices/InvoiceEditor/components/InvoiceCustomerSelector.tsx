import React from 'react';
import { Check, Phone, Plus, User as UserIcon, UserPlus, X } from 'lucide-react';
import type { Customer, Invoice } from '../../../../types';
import { Badge } from '../../../../components/ui/Badge';
import { Button, IconButton } from '../../../../components/ui/Button';
import { Input } from '../../../../components/ui/Field';

export interface InvoiceCustomerSelectorProps {
  invoiceType: Invoice['type'];
  customerName: string;
  customersCount: number;
  filteredCustomers: Customer[];
  exactCustomerMatch: Customer | null;
  dropdownOpen: boolean;
  dropdownRef: React.RefObject<HTMLDivElement | null>;
  successMsg: string;
  /** `customer` when a registered one was picked; typing a name leaves the choice open. */
  onChangeName: (name: string, customer?: Customer) => void;
  onSetDropdownOpen: (open: boolean) => void;
  onOpenNewCustomerModal: () => void;
  onQuickAddCustomer: (name: string) => void;
}

export const InvoiceCustomerSelector: React.FC<InvoiceCustomerSelectorProps> = ({
  invoiceType,
  customerName,
  customersCount,
  filteredCustomers,
  exactCustomerMatch,
  dropdownOpen,
  dropdownRef,
  successMsg,
  onChangeName,
  onSetDropdownOpen,
  onOpenNewCustomerModal,
  onQuickAddCustomer,
}) => {
  const isProductivity = invoiceType === 'إنتاجية';

  return (
    <div ref={dropdownRef}>
      <div className="flex flex-wrap justify-between items-center gap-2 mb-1.5">
        <label htmlFor="invoice-customer-input" className="text-sm font-medium text-ink">
          {isProductivity ? 'اسم الفني / منفذ الأعمال' : 'الزبون / العميل'}
          <span className="text-danger-ink ms-0.5" aria-hidden="true">
            *
          </span>
        </label>
        {!isProductivity && (
          <Button
            variant="ghost"
            size="sm"
            icon={UserPlus}
            onClick={onOpenNewCustomerModal}
            title="إضافة عميل جديد وتعبئة بياناته"
            className="text-brand-ink"
          >
            إضافة زبون جديد للسجل
          </Button>
        )}
      </div>

      <div className="relative">
        <div className="relative">
          <Input
            id="invoice-customer-input"
            type="text"
            autoComplete="off"
            className="pe-36 font-semibold"
            value={customerName}
            onChange={(e) => {
              onChangeName(e.target.value);
              onSetDropdownOpen(true);
            }}
            onFocus={() => onSetDropdownOpen(true)}
            placeholder={isProductivity ? 'اكتب اسم الفني المستفيد...' : 'ابحث أو اختر أو اكتب اسم العميل...'}
          />
          <div className="absolute end-1.5 top-1/2 -translate-y-1/2 flex items-center gap-1">
            {exactCustomerMatch && (
              <Badge tone="success">
                <Check className="w-3 h-3" aria-hidden="true" /> مسجل بالسجل
              </Badge>
            )}
            {customerName && (
              <IconButton
                icon={X}
                label="مسح"
                size="sm"
                onClick={() => {
                  onChangeName('');
                  onSetDropdownOpen(true);
                }}
              />
            )}
          </div>
        </div>

        {dropdownOpen && !isProductivity && (
          <div className="absolute z-50 inset-x-0 top-full mt-1 bg-surface-card border border-border-subtle rounded-card shadow-overlay overflow-hidden">
            {customerName.trim() && !exactCustomerMatch && (
              <div className="p-2.5 bg-success-soft border-b border-border-subtle flex flex-wrap items-center justify-between gap-2">
                <button
                  type="button"
                  className="flex items-center gap-2 flex-1 min-w-0 text-start cursor-pointer rounded-control focus-visible:outline-2 focus-visible:outline-brand-primary"
                  onClick={() => onQuickAddCustomer(customerName.trim())}
                >
                  <span className="w-8 h-8 rounded-control bg-success-ink text-white flex items-center justify-center shrink-0">
                    <Plus className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <span className="text-sm text-success-ink min-w-0">
                    <span>إضافة سريعة: </span>
                    <span className="font-bold">"{customerName.trim()}"</span>
                    <span className="text-[11px] block">{invoiceType === 'نهائية' ? 'أو أكمل الفاتورة، وسيُسجَّل عند حفظها' : 'حفظ مباشرة في قائمة العملاء وتحديده للفاتورة'}</span>
                  </span>
                </button>
                <Button
                  variant="secondary"
                  size="sm"
                  icon={UserPlus}
                  onClick={onOpenNewCustomerModal}
                  title="إضافة الزبون مع رقم الهاتف والملاحظات"
                >
                  مع تفاصيل (هاتف...)
                </Button>
              </div>
            )}

            <div className="max-h-60 overflow-y-auto divide-y divide-border-subtle" role="listbox" aria-label="العملاء">
              {filteredCustomers.length > 0
                ? filteredCustomers.map((c) => {
                    const isSelected = customerName.trim() === c.name.trim();
                    return (
                      <button
                        type="button"
                        role="option"
                        aria-selected={isSelected}
                        key={c.id}
                        className={`w-full p-3 text-start cursor-pointer flex items-center justify-between gap-2 transition-colors hover:bg-surface-muted ${
                          isSelected ? 'bg-brand-soft' : ''
                        }`}
                        onClick={() => {
                          onChangeName(c.name, c);
                          onSetDropdownOpen(false);
                        }}
                      >
                        <span className="flex items-center gap-2.5 min-w-0">
                          <span
                            className={`w-8 h-8 rounded-control flex items-center justify-center shrink-0 ${
                              isSelected ? 'bg-brand-primary text-white' : 'bg-surface-muted text-ink-muted'
                            }`}
                          >
                            <UserIcon className="w-4 h-4" aria-hidden="true" />
                          </span>
                          <span className="min-w-0">
                            <span className="text-sm font-semibold text-ink flex items-center gap-2">
                              <span className="truncate">{c.name}</span>
                              {isSelected && (
                                <Check className="w-3.5 h-3.5 text-brand-ink shrink-0" aria-hidden="true" />
                              )}
                            </span>
                            {c.notes && <span className="block text-xs text-ink-muted mt-0.5">{c.notes}</span>}
                          </span>
                        </span>
                        {c.phone && (
                          <span className="text-xs text-ink-muted bg-surface-muted px-2 py-1 rounded-control flex items-center gap-1 tabular-nums shrink-0">
                            <Phone className="w-3 h-3" aria-hidden="true" />
                            <span dir="ltr">{c.phone}</span>
                          </span>
                        )}
                      </button>
                    );
                  })
                : !customerName.trim() && (
                    <div className="p-4 text-center text-xs text-ink-muted">
                      لا يوجد عملاء محفوظون بعد. اكتب اسماً لإضافته كعميل جديد.
                    </div>
                  )}
            </div>

            <div className="py-1.5 px-3 bg-surface-muted border-t border-border-subtle flex justify-between items-center gap-2 text-xs text-ink-muted">
              <span>
                العملاء المسجلون: <strong className="tabular-nums text-ink">{customersCount}</strong>
              </span>
              <Button variant="ghost" size="sm" icon={Plus} onClick={onOpenNewCustomerModal} className="text-brand-ink">
                إضافة زبون جديد
              </Button>
            </div>
          </div>
        )}
      </div>

      {successMsg && (
        <div
          className="mt-2 px-3 py-2 bg-success-soft rounded-control text-success-ink text-xs font-semibold flex items-center gap-2"
          role="status"
        >
          <Check className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{successMsg}</span>
        </div>
      )}
    </div>
  );
};
