import React from 'react';
import { Search, Users } from 'lucide-react';
import type { ResponsiveViewMode } from '../../../hooks/useResponsiveViewMode';
import { formatCurrency } from '../../../utils/formatters';
import { ReportsViewModeToggle } from './ReportsViewModeToggle';

export interface CustomerPerformanceRow {
  name: string;
  invoiceCount: number;
  prelimCount: number;
  totalNet: number;
  totalDiscount: number;
  lastDate: string;
}

interface CustomersPerformanceSectionProps {
  customers: CustomerPerformanceRow[];
  customerSearch: string;
  onSearchChange: (value: string) => void;
  canViewFinancials: boolean;
  viewMode: ResponsiveViewMode;
  onViewModeChange: (mode: ResponsiveViewMode) => void;
}

/** Customers ranking table and mobile-friendly cards view (Zero-Loss parity). */
export const CustomersPerformanceSection: React.FC<CustomersPerformanceSectionProps> = ({
  customers,
  customerSearch,
  onSearchChange,
  canViewFinancials,
  viewMode,
  onViewModeChange,
}) => {
  const visibleCustomers = customers.slice(0, 30);

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
      <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-blue-50 text-blue-600 flex items-center justify-center flex-shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-black text-slate-900 text-base">تقرير أداء العملاء ({customers.length})</h3>
            <p className="text-xs text-slate-500">ترتيب العملاء حسب إجمالي المشتريات وعدد الفواتير وتاريخ آخر تعامل</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
          <div className="relative flex-1 min-w-[200px] sm:w-64 sm:flex-initial">
            <Search className="w-4 h-4 text-slate-400 absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={customerSearch}
              onChange={e => onSearchChange(e.target.value)}
              placeholder="بحث باسم العميل..."
              className="w-full min-h-[38px] ps-9 pe-3 py-2 text-xs font-bold bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-blue-500"
            />
          </div>
          <ReportsViewModeToggle viewMode={viewMode} onChange={onViewModeChange} />
        </div>
      </div>

      {viewMode === 'table' ? (
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs sm:text-sm">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="p-3.5 font-bold">#</th>
                <th className="p-3.5 font-bold">اسم العميل</th>
                <th className="p-3.5 font-bold text-center">فواتير نهائية</th>
                <th className="p-3.5 font-bold text-center">فواتير مبدئية</th>
                {canViewFinancials && <th className="p-3.5 font-bold">إجمالي المبيعات</th>}
                {canViewFinancials && <th className="p-3.5 font-bold">الخصومات</th>}
                <th className="p-3.5 font-bold">آخر تعامل</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {customers.length === 0 ? (
                <tr>
                  <td colSpan={canViewFinancials ? 7 : 5} className="p-8 text-center text-slate-400 font-medium">
                    لا توجد معاملات عملاء مطابقة للبحث أو الفترة المحددة
                  </td>
                </tr>
              ) : (
                visibleCustomers.map((c, idx) => (
                  <tr key={c.name} className="hover:bg-slate-50/80 transition-colors">
                    <td className="p-3.5 font-mono tabular-nums text-slate-400 font-bold">{idx + 1}</td>
                    <td className="p-3.5 font-bold text-slate-900">{c.name}</td>
                    <td className="p-3.5 text-center">
                      <span className="px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 font-bold text-xs tabular-nums">{c.invoiceCount}</span>
                    </td>
                    <td className="p-3.5 text-center">
                      <span className="px-2.5 py-0.5 rounded-full bg-amber-50 text-amber-700 font-bold text-xs tabular-nums">{c.prelimCount}</span>
                    </td>
                    {canViewFinancials && (
                      <td className="p-3.5 font-mono tabular-nums font-black text-slate-900">{formatCurrency(c.totalNet)} د.ل</td>
                    )}
                    {canViewFinancials && (
                      <td className="p-3.5 font-mono tabular-nums text-rose-600">{formatCurrency(c.totalDiscount)} د.ل</td>
                    )}
                    <td className="p-3.5 font-mono tabular-nums text-slate-500 text-xs">{c.lastDate || '--'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : visibleCustomers.length === 0 ? (
        <div className="p-8 text-center text-slate-400 text-xs sm:text-sm font-medium">
          لا توجد معاملات عملاء مطابقة للبحث أو الفترة المحددة
        </div>
      ) : (
        <div className="p-4 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
          {visibleCustomers.map((c, idx) => (
            <div key={c.name} className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-6 h-6 rounded-lg bg-slate-200/80 text-slate-700 font-mono tabular-nums text-[11px] font-black flex items-center justify-center flex-shrink-0">
                    {idx + 1}
                  </span>
                  <h4 className="font-bold text-slate-900 text-sm break-words">{c.name}</h4>
                </div>
                <span className="text-[11px] font-mono tabular-nums text-slate-500 whitespace-nowrap">
                  آخر تعامل: {c.lastDate || '--'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 font-bold border border-blue-100 tabular-nums">
                  فواتير نهائية: {c.invoiceCount}
                </span>
                <span className="px-2.5 py-1 rounded-full bg-amber-50 text-amber-700 font-bold border border-amber-100 tabular-nums">
                  فواتير مبدئية: {c.prelimCount}
                </span>
              </div>

              {canViewFinancials && (
                <div className="pt-2.5 border-t border-slate-200/80 grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <div className="text-[11px] text-slate-500">إجمالي المبيعات</div>
                    <div className="font-mono tabular-nums font-black text-slate-900 mt-0.5">
                      {formatCurrency(c.totalNet)} د.ل
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-slate-500">الخصومات</div>
                    <div className="font-mono tabular-nums font-bold text-rose-600 mt-0.5">
                      {formatCurrency(c.totalDiscount)} د.ل
                    </div>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
