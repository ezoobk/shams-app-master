import React from 'react';
import { Search, TrendingUp } from 'lucide-react';
import type { ResponsiveViewMode } from '../../../hooks/useResponsiveViewMode';
import { formatCurrency } from '../../../utils/formatters';
import { ReportsViewModeToggle } from './ReportsViewModeToggle';

export interface MaterialPriceVarianceRow {
  name: string;
  unit: string;
  totalQty: number;
  totalSpend: number;
  minPrice: number;
  maxPrice: number;
  latestPrice: number;
  occurrences: number;
  changePct: number;
}

interface MaterialPriceVarianceSectionProps {
  materials: MaterialPriceVarianceRow[];
  materialSearch: string;
  onSearchChange: (value: string) => void;
  canViewFinancials: boolean;
  viewMode: ResponsiveViewMode;
  onViewModeChange: (mode: ResponsiveViewMode) => void;
}

/** Purchased material price variance table and mobile-friendly cards view. */
export const MaterialPriceVarianceSection: React.FC<MaterialPriceVarianceSectionProps> = ({
  materials,
  materialSearch,
  onSearchChange,
  canViewFinancials,
  viewMode,
  onViewModeChange,
}) => {
  const visibleMaterials = materials.slice(0, 30);

  const renderVarianceBadge = (m: MaterialPriceVarianceRow) =>
    m.occurrences > 1 && Math.abs(m.changePct) > 0.1 ? (
      <span
        className={`px-2 py-0.5 rounded-full text-xs font-bold font-mono tabular-nums ${
          m.changePct > 0 ? 'bg-danger-soft text-danger-ink' : 'bg-success-soft text-success-ink'
        }`}
      >
        {m.changePct > 0 ? `+${m.changePct.toFixed(1)}%` : `${m.changePct.toFixed(1)}%`}
      </span>
    ) : (
      <span className="text-xs text-ink-muted">ثابت</span>
    );

  return (
    <div className="bg-surface-card rounded-card border border-border-subtle shadow-card overflow-hidden">
      <div className="p-4 sm:p-5 border-b border-border-subtle flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-control bg-warning-soft text-warning-ink flex items-center justify-center flex-shrink-0">
            <TrendingUp className="w-5 h-5" />
          </div>
          <div>
            <h3 className="font-black text-ink text-base">تتبع أسعار المواد المشتراة ({materials.length})</h3>
            <p className="text-xs text-ink-muted">مقارنة أدنى وأعلى وآخر سعر شراء للمواد عبر فواتير الموردين</p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 w-full lg:w-auto">
          <div className="relative flex-1 min-w-[200px] sm:w-64 sm:flex-initial">
            <Search className="w-4 h-4 text-ink-muted absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={materialSearch}
              onChange={e => onSearchChange(e.target.value)}
              placeholder="بحث باسم المادة..."
              className="w-full min-h-[38px] ps-9 pe-3 py-2 text-xs font-bold bg-surface-muted border border-border-subtle rounded-control focus:outline-none focus:border-warning-ink"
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
                <th className="p-3.5 font-bold">اسم الصنف / المادة</th>
                <th className="p-3.5 font-bold text-center">إجمالي الكمية</th>
                {canViewFinancials && <th className="p-3.5 font-bold">أدنى سعر</th>}
                {canViewFinancials && <th className="p-3.5 font-bold">أعلى سعر</th>}
                {canViewFinancials && <th className="p-3.5 font-bold">آخر سعر</th>}
                {canViewFinancials && <th className="p-3.5 font-bold text-center">التغيّر</th>}
                {canViewFinancials && <th className="p-3.5 font-bold">إجمالي الإنفاق</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {materials.length === 0 ? (
                <tr>
                  <td colSpan={canViewFinancials ? 7 : 2} className="p-8 text-center text-ink-muted">
                    لا توجد أصناف مشتراة مطابقة في هذه الفترة
                  </td>
                </tr>
              ) : (
                visibleMaterials.map(m => (
                  <tr key={m.name} className="hover:bg-surface-muted">
                    <td className="p-3.5 font-bold text-ink">
                      {m.name}
                      <span className="text-[11px] font-normal text-ink-muted ms-1.5">({m.unit})</span>
                    </td>
                    <td className="whitespace-nowrap p-3.5 text-center font-mono tabular-nums font-bold text-ink">{m.totalQty}</td>
                    {canViewFinancials && <td className="whitespace-nowrap p-3.5 font-mono tabular-nums text-success-ink">{formatCurrency(m.minPrice)}</td>}
                    {canViewFinancials && <td className="whitespace-nowrap p-3.5 font-mono tabular-nums text-danger-ink">{formatCurrency(m.maxPrice)}</td>}
                    {canViewFinancials && <td className="whitespace-nowrap p-3.5 font-mono tabular-nums font-bold text-ink">{formatCurrency(m.latestPrice)}</td>}
                    {canViewFinancials && (
                      <td className="p-3.5 text-center">{renderVarianceBadge(m)}</td>
                    )}
                    {canViewFinancials && <td className="whitespace-nowrap p-3.5 font-mono tabular-nums font-black text-ink">{formatCurrency(m.totalSpend)} د.ل</td>}
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : visibleMaterials.length === 0 ? (
        <div className="p-8 text-center text-ink-muted text-xs sm:text-sm">
          لا توجد أصناف مشتراة مطابقة في هذه الفترة
        </div>
      ) : (
        <div className="p-4 grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
          {visibleMaterials.map(m => (
            <div key={m.name} className="rounded-control border border-border-subtle bg-surface-muted p-3.5 space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h4 className="font-bold text-ink text-sm break-words">
                    {m.name}
                    <span className="text-[11px] font-normal text-ink-muted ms-1.5">({m.unit})</span>
                  </h4>
                  <div className="text-xs text-ink-muted mt-1">
                    إجمالي الكمية: <span className="whitespace-nowrap font-mono tabular-nums font-bold text-ink">{m.totalQty}</span>
                  </div>
                </div>
                {canViewFinancials && <div className="flex-shrink-0">{renderVarianceBadge(m)}</div>}
              </div>

              {canViewFinancials && (
                <>
                  <div className="grid grid-cols-3 gap-2 rounded-lg bg-surface-card p-2.5 border border-border-subtle text-xs">
                    <div>
                      <div className="text-[10px] text-ink-muted">أدنى سعر</div>
                      <div className="whitespace-nowrap font-mono tabular-nums font-bold text-success-ink mt-0.5">{formatCurrency(m.minPrice)}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-ink-muted">أعلى سعر</div>
                      <div className="whitespace-nowrap font-mono tabular-nums font-bold text-danger-ink mt-0.5">{formatCurrency(m.maxPrice)}</div>
                    </div>
                    <div>
                      <div className="text-[10px] text-ink-muted">آخر سعر</div>
                      <div className="whitespace-nowrap font-mono tabular-nums font-black text-ink mt-0.5">{formatCurrency(m.latestPrice)}</div>
                    </div>
                  </div>
                  <div className="pt-1 flex items-center justify-between text-xs border-t border-border-subtle">
                    <span className="font-bold text-ink-muted">إجمالي الإنفاق</span>
                    <span className="whitespace-nowrap font-mono tabular-nums font-black text-ink">{formatCurrency(m.totalSpend)} د.ل</span>
                  </div>
                </>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
