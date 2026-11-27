import React from 'react';
import { Check, Phone, Plus, User as UserIcon, UserPlus, X } from 'lucide-react';
import type { Customer, Invoice } from '../../../../types';

export interface InvoiceCustomerSelectorProps {
  invoiceType: Invoice['type'];
  customerName: string;
  customersCount: number;
  filteredCustomers: Customer[];
  exactCustomerMatch: Customer | null;
  dropdownOpen: boolean;
  dropdownRef: React.RefObject<HTMLDivElement | null>;
  successMsg: string;
  onChangeName: (name: string) => void;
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
    <div className="mb-5 sm:mb-6" ref={dropdownRef}>
      <div className="flex justify-between items-center mb-1">
        <label className="block text-xs sm:text-sm font-bold text-slate-700">
          {isProductivity ? 'اسم الفني / منفذ الأعمال *' : 'الزبون / العميل *'}
        </label>
        {!isProductivity && (
          <button
            type="button"
            onClick={onOpenNewCustomerModal}
            className="text-xs text-blue-600 hover:text-blue-800 font-bold flex items-center gap-1 transition-colors"
            title="إضافة عميل جديد وتعبئة بياناته"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>+ إضافة زبون جديد للسجل</span>
          </button>
        )}
      </div>

      <div className="relative">
        <div className="relative">
          <input
            type="text"
            className="w-full p-2.5 pe-10 border border-slate-300 rounded-lg outline-none focus:border-blue-500 focus:ring-1 focus:ring-blue-500 font-bold text-slate-800 text-sm transition-all"
            value={customerName}
            onChange={(e) => {
              onChangeName(e.target.value);
              onSetDropdownOpen(true);
            }}
            onFocus={() => onSetDropdownOpen(true)}
            placeholder={isProductivity ? 'اكتب اسم الفني المستفيد...' : 'ابحث أو اختر أو اكتب اسم العميل...'}
          />
          <div className="absolute end-3 top-1/2 -translate-y-1/2 flex items-center gap-1.5 text-slate-400">
            {exactCustomerMatch && (
              <span className="flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200">
                <Check className="w-3 h-3 text-emerald-600" /> مسجل بالسجل
              </span>
            )}
            {customerName && (
              <button
                type="button"
                onClick={() => {
                  onChangeName('');
                  onSetDropdownOpen(true);
                }}
                className="hover:text-slate-600 p-0.5"
                title="مسح"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>
        </div>

        {dropdownOpen && !isProductivity && (
          <div className="absolute z-50 left-0 right-0 top-full mt-1 bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden animate-in fade-in zoom-in-95">
            {customerName.trim() && !exactCustomerMatch && (
              <div className="p-2.5 bg-emerald-50 hover:bg-emerald-100/80 border-b border-emerald-200 text-emerald-900 flex items-center justify-between gap-3 transition-colors">
                <div
                  className="flex items-center gap-2 flex-1 cursor-pointer"
                  onClick={() => onQuickAddCustomer(customerName.trim())}
                >
                  <div className="w-7 h-7 rounded-lg bg-emerald-600 text-white flex items-center justify-center shrink-0 shadow-2xs">
                    <Plus className="w-4 h-4" />
                  </div>
                  <div className="text-xs sm:text-sm">
                    <span className="font-medium text-emerald-800">إضافة سريعة: </span>
                    <span className="font-black text-emerald-900">"{customerName.trim()}"</span>
                    <span className="text-[11px] text-emerald-700 block font-normal">
                      حفظ مباشرة في قائمة العملاء وتحديده للفاتورة
                    </span>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={onOpenNewCustomerModal}
                  className="text-xs font-bold bg-white text-emerald-800 border border-emerald-300 hover:bg-emerald-600 hover:text-white px-3 py-1.5 rounded-lg shadow-2xs transition-all shrink-0 flex items-center gap-1"
                  title="إضافة الزبون مع رقم الهاتف والملاحظات"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>+ مع تفاصيل (هاتف...)</span>
                </button>
              </div>
            )}

            <div className="max-h-60 overflow-y-auto divide-y divide-slate-100">
              {filteredCustomers.length > 0 ? (
                filteredCustomers.map((c) => {
                  const isSelected = customerName.trim() === c.name.trim();
                  return (
                    <div
                      key={c.id}
                      className={`p-3 cursor-pointer hover:bg-blue-50/70 flex items-center justify-between transition-colors ${
                        isSelected ? 'bg-blue-50/90 text-blue-900 font-bold' : 'text-slate-800'
                      }`}
                      onClick={() => {
                        onChangeName(c.name);
                        onSetDropdownOpen(false);
                      }}
                    >
                      <div className="flex items-center gap-2.5">
                        <div
                          className={`w-8 h-8 rounded-lg flex items-center justify-center text-xs font-bold ${
                            isSelected ? 'bg-blue-600 text-white' : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          <UserIcon className="w-4 h-4" />
                        </div>
                        <div>
                          <div className="text-sm font-bold flex items-center gap-2">
                            <span>{c.name}</span>
                            {isSelected && <Check className="w-3.5 h-3.5 text-blue-600" />}
                          </div>
                          {c.notes && <div className="text-xs text-slate-400 mt-0.5">{c.notes}</div>}
                        </div>
                      </div>
                      {c.phone && (
                        <div className="text-xs font-mono text-slate-500 bg-slate-100 px-2.5 py-1 rounded-md dir-ltr flex items-center gap-1 tabular-nums">
                          <Phone className="w-3 h-3 text-slate-400" />
                          <span>{c.phone}</span>
                        </div>
                      )}
                    </div>
                  );
                })
              ) : (
                !customerName.trim() && (
                  <div className="p-4 text-center text-xs text-slate-400">
                    لا يوجد عملاء محفوظون بعد. اكتب اسماً لإضافته كعميل جديد.
                  </div>
                )
              )}
            </div>

            <div className="p-2 bg-slate-50 border-t border-slate-200 flex justify-between items-center text-xs text-slate-500 px-3">
              <span>
                العملاء المسجلون: <strong className="tabular-nums">{customersCount}</strong>
              </span>
              <button
                type="button"
                onClick={onOpenNewCustomerModal}
                className="text-blue-600 hover:text-blue-800 font-bold flex items-center gap-1"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة زبون جديد</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {successMsg && (
        <div className="mt-2 p-2.5 bg-emerald-50 border border-emerald-300 rounded-lg text-emerald-800 text-xs font-bold flex items-center gap-2 animate-in fade-in">
          <Check className="w-4 h-4 text-emerald-600 shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}
    </div>
  );
};
