import React from 'react';
import { Building2, Edit, FileText, MapPin, Phone, ShoppingBag, Trash2 } from 'lucide-react';
import type { Supplier } from '../../../types';
import { formatCurrency } from '../../../utils/formatters';

interface SupplierCardsGridProps {
  suppliers: Supplier[];
  /** True when search or filters are active (changes the empty-state message). */
  isFiltered: boolean;
  getInvoicesCount: (supplier: Supplier) => number;
  canEdit: boolean;
  canDelete: boolean;
  onEdit: (supplier: Supplier) => void;
  onDelete: (supplier: Supplier) => void;
  onViewInvoices: (supplier: Supplier) => void;
  /** Opens the account statement; omitted when the user lacks `payments:view`. */
  onViewStatement?: (supplier: Supplier) => void;
  /** Current balance (what we owe the supplier); omitted when the user lacks `payments:view`. */
  getBalance?: (supplier: Supplier) => number;
}

/** Responsive mobile-friendly card grid displaying supplier profiles and purchase invoice counters. */
export const SupplierCardsGrid: React.FC<SupplierCardsGridProps> = ({
  suppliers,
  isFiltered,
  getInvoicesCount,
  canEdit,
  canDelete,
  onEdit,
  onDelete,
  onViewInvoices,
  onViewStatement,
  getBalance,
}) => {
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      {suppliers.map((s, idx) => {
        const invCount = getInvoicesCount(s);
        const balance = getBalance?.(s);
        return (
          <div
            key={s.id}
            className="bg-white rounded-2xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow p-4 sm:p-5 flex flex-col justify-between"
          >
            <div>
              <div className="flex flex-wrap items-start justify-between gap-2 mb-3">
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <div className="w-10 h-10 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center font-bold flex-shrink-0">
                    <Building2 className="w-5 h-5" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-bold text-slate-800 text-base break-words">{s.name}</h3>
                    <span className="text-[11px] text-slate-400 font-mono tabular-nums">#{idx + 1}</span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1 shrink-0">
                  {canEdit && (
                    <button
                      onClick={() => onEdit(s)}
                      className="text-slate-500 hover:text-blue-600 hover:bg-blue-50 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg transition-colors"
                      title="تعديل المورد"
                    >
                      <Edit className="w-4 h-4" />
                    </button>
                  )}
                  {canDelete && (
                    <button
                      onClick={() => onDelete(s)}
                      className="text-slate-500 hover:text-red-600 hover:bg-red-50 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg transition-colors"
                      title="حذف المورد"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              <div className="space-y-2 mb-4 text-xs text-slate-600">
                {s.phone ? (
                  <div className="flex items-center gap-2">
                    <Phone className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                    <span className="font-mono font-semibold dir-ltr tabular-nums">{s.phone}</span>
                  </div>
                ) : null}
                {s.address ? (
                  <div className="flex items-center gap-2">
                    <MapPin className="w-3.5 h-3.5 text-slate-400 flex-shrink-0" />
                    <span className="truncate">{s.address}</span>
                  </div>
                ) : null}
                {s.notes ? (
                  <div className="bg-slate-50 p-2.5 rounded-lg border border-slate-100 text-[11px] text-slate-500 line-clamp-2">
                    {s.notes}
                  </div>
                ) : null}
              </div>
            </div>

            {balance !== undefined && (
              <div className="flex items-center justify-between bg-slate-50 border border-slate-100 rounded-xl px-3 py-2 mb-2 text-xs">
                <span className="font-bold text-slate-500">الرصيد المستحق</span>
                <span
                  className={`font-black tabular-nums ${
                    balance > 0.0005 ? 'text-red-600' : balance < -0.0005 ? 'text-emerald-700' : 'text-slate-400'
                  }`}
                  dir="ltr"
                >
                  {formatCurrency(balance)}
                </span>
              </div>
            )}
            <div className="pt-3 border-t border-slate-100 mt-2">
              <button
                onClick={() => onViewInvoices(s)}
                className="w-full min-h-[38px] flex items-center justify-between px-3 py-2 bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 rounded-xl text-xs font-bold transition-all shadow-sm group"
              >
                <span className="flex items-center gap-2">
                  <ShoppingBag className="w-4 h-4 text-indigo-600 group-hover:scale-110 transition-transform" />
                  <span>عرض فواتير المورد</span>
                </span>
                <span
                  className={`text-[10px] font-bold tabular-nums px-2 py-0.5 rounded-full ${
                    invCount > 0 ? 'bg-indigo-600 text-white' : 'bg-slate-200 text-slate-600'
                  }`}
                >
                  {invCount} {invCount === 1 ? 'فاتورة' : 'فواتير'}
                </span>
              </button>
              {onViewStatement && (
                <button
                  onClick={() => onViewStatement(s)}
                  className="w-full min-h-[38px] mt-2 flex items-center justify-center gap-2 px-3 py-2 bg-white hover:bg-indigo-50 text-indigo-700 border border-indigo-200 rounded-xl text-xs font-bold transition-all"
                >
                  <FileText className="w-4 h-4" /> كشف حساب المورد
                </button>
              )}
            </div>
          </div>
        );
      })}
      {suppliers.length === 0 && (
        <div className="col-span-full bg-white p-10 rounded-2xl border border-slate-200 text-center text-slate-400 font-medium">
          {isFiltered ? 'لا توجد نتائج تطابق بحثك' : 'لا يوجد موردون مضافون حالياً.'}
        </div>
      )}
    </div>
  );
};
