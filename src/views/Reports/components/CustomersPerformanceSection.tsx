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
    <div className="bg-surface-card rounded-card border border-border-subtle shadow-card overflow-hidden">
      <div className="p-4 sm:p-5 border-b border-border-subtle flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-control bg-brand-soft text-brand-ink flex items-center justify-center flex-shrink-0">
            <Users className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-black text-ink text-base">تقرير أداء العملاء ({customers.length})</h3>
            <p className="text-xs text-ink-muted">ترتيب العملاء حسب إجمالي المشتريات وعدد الفواتير وتاريخ آخر تعامل</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
          <div className="relative flex-1 min-w-[200px] sm:w-64 sm:flex-initial">
            <Search className="w-4 h-4 text-ink-muted absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={customerSearch}
              onChange={e => onSearchChange(e.target.value)}
              placeholder="بحث باسم العميل..."
              className="w-full min-h-[38px] ps-9 pe-3 py-2 text-xs font-bold bg-surface-muted border border-border-subtle rounded-control focus:outline-none focus:border-brand-primary"
            />
          </div>
          <ReportsViewModeToggle viewMode={viewMode} onChange={onViewModeChange} />
        </div>
      </div>

      {viewMode === 'table' ? (
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs sm:text-sm">
            <thead className="bg-surface-muted text-ink-muted border-b border-border-subtle">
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
            <tbody className="divide-y divide-border-subtle">
              {customers.length === 0 ? (
                <tr>
                  <td colSpan={canViewFinancials ? 7 : 5} className="p-8 text-center text-ink-muted font-medium">
                    لا توجد معاملات عملاء مطابقة للبحث أو الفترة المحددة
                  </td>
                </tr>
              ) : (
                visibleCustomers.map((c, idx) => (
                  <tr key={c.name} className="hover:bg-surface-muted transition-colors">
                    <td className="whitespace-nowrap p-3.5 font-mono tabular-nums text-ink-muted font-bold">{idx + 1}</td>
                    <td className="p-3.5 font-bold text-ink">{c.name}</td>
                    <td className="p-3.5 text-center">
                      <span className="px-2.5 py-0.5 rounded-full bg-brand-soft text-brand-ink font-bold text-xs tabular-nums">{c.invoiceCount}</span>
                    </td>
                    <td className="p-3.5 text-center">
                      <span className="px-2.5 py-0.5 rounded-full bg-warning-soft text-warning-ink font-bold text-xs tabular-nums">{c.prelimCount}</span>
                    </td>
                    {canViewFinancials && (
                      <td className="whitespace-nowrap p-3.5 font-mono tabular-nums font-black text-ink">{formatCurrency(c.totalNet)} د.ل</td>
                    )}
                    {canViewFinancials && (
                      <td className="whitespace-nowrap p-3.5 font-mono tabular-nums text-danger-ink">{formatCurrency(c.totalDiscount)} د.ل</td>
                    )}
                    <td className="whitespace-nowrap p-3.5 font-mono tabular-nums text-ink-muted text-xs">{c.lastDate || '--'}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : visibleCustomers.length === 0 ? (
        <div className="p-8 text-center text-ink-muted text-xs sm:text-sm font-medium">
          لا توجد معاملات عملاء مطابقة للبحث أو الفترة المحددة
        </div>
      ) : (
        <div className="p-4 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
          {visibleCustomers.map((c, idx) => (
            <div key={c.name} className="rounded-control border border-border-subtle bg-surface-muted p-3.5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="whitespace-nowrap w-6 h-6 rounded-lg bg-surface-muted text-ink font-mono tabular-nums text-[11px] font-black flex items-center justify-center flex-shrink-0">
                    {idx + 1}
                  </span>
                  <h4 className="font-bold text-ink text-sm break-words">{c.name}</h4>
                </div>
                <span className="text-[11px] font-mono tabular-nums text-ink-muted whitespace-nowrap">
                  آخر تعامل: {c.lastDate || '--'}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="px-2.5 py-1 rounded-full bg-brand-soft text-brand-ink font-bold border border-brand-soft tabular-nums">
                  فواتير نهائية: {c.invoiceCount}
                </span>
                <span className="px-2.5 py-1 rounded-full bg-warning-soft text-warning-ink font-bold border border-warning-soft tabular-nums">
                  فواتير مبدئية: {c.prelimCount}
                </span>
              </div>

              {canViewFinancials && (
                <div className="pt-2.5 border-t border-border-subtle grid grid-cols-2 gap-2 text-xs">
                  <div>
                    <div className="text-[11px] text-ink-muted">إجمالي المبيعات</div>
                    <div className="whitespace-nowrap font-mono tabular-nums font-black text-ink mt-0.5">
                      {formatCurrency(c.totalNet)} د.ل
                    </div>
                  </div>
                  <div>
                    <div className="text-[11px] text-ink-muted">الخصومات</div>
                    <div className="whitespace-nowrap font-mono tabular-nums font-bold text-danger-ink mt-0.5">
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
