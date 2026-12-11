import React from 'react';
import type { ResponsiveViewMode } from '../../../hooks/useResponsiveViewMode';
import { formatCurrency } from '../../../utils/formatters';
import { ReportsViewModeToggle } from './ReportsViewModeToggle';

export interface TechnicianPerformanceRow {
  name: string;
  invoiceCount: number;
  unitCount: number;
  totalCost: number;
  specialties: Set<string>;
}

interface TechniciansPerformanceSectionProps {
  technicians: TechnicianPerformanceRow[];
  canViewFinancials: boolean;
  viewMode: ResponsiveViewMode;
  onViewModeChange: (mode: ResponsiveViewMode) => void;
}

/** Technicians productivity table and mobile-friendly cards view. */
export const TechniciansPerformanceSection: React.FC<TechniciansPerformanceSectionProps> = ({
  technicians,
  canViewFinancials,
  viewMode,
  onViewModeChange,
}) => (
  <div className="bg-surface-card rounded-card border border-border-subtle shadow-card overflow-hidden">
    <div className="p-4 sm:p-5 border-b border-border-subtle flex flex-wrap items-center justify-between gap-3">
      <div>
        <h3 className="font-black text-ink text-base">أداء ومستحقات الفنيين</h3>
        <p className="text-xs text-ink-muted">عدد الوحدات المنجزة والتخصصات من واقع فواتير الإنتاجية</p>
      </div>
      <ReportsViewModeToggle viewMode={viewMode} onChange={onViewModeChange} />
    </div>

    {viewMode === 'table' ? (
      <div className="overflow-x-auto">
        <table className="w-full text-start text-xs sm:text-sm">
          <thead className="bg-surface-muted text-ink-muted border-b border-border-subtle">
            <tr>
              <th className="p-3.5 font-bold">اسم الفني</th>
              <th className="p-3.5 font-bold">التخصصات</th>
              <th className="p-3.5 font-bold text-center">الوحدات</th>
              {canViewFinancials && <th className="p-3.5 font-bold">الإجمالي</th>}
              {canViewFinancials && <th className="p-3.5 font-bold">متوسط/وحدة</th>}
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle">
            {technicians.length === 0 ? (
              <tr>
                <td colSpan={canViewFinancials ? 5 : 3} className="p-8 text-center text-ink-muted">
                  لا توجد فواتير إنتاجية في هذه الفترة
                </td>
              </tr>
            ) : (
              technicians.map(t => (
                <tr key={t.name} className="hover:bg-surface-muted">
                  <td className="p-3.5 font-bold text-ink">{t.name}</td>
                  <td className="p-3.5 text-xs text-ink-muted">{Array.from(t.specialties).join('، ') || '--'}</td>
                  <td className="p-3.5 text-center font-bold tabular-nums text-info-ink">{t.unitCount}</td>
                  {canViewFinancials && <td className="whitespace-nowrap p-3.5 font-mono tabular-nums font-black">{formatCurrency(t.totalCost)} د.ل</td>}
                  {canViewFinancials && (
                    <td className="whitespace-nowrap p-3.5 font-mono tabular-nums text-ink-muted">
                      {t.unitCount > 0 ? formatCurrency(t.totalCost / t.unitCount) : '0.00'} د.ل
                    </td>
                  )}
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    ) : technicians.length === 0 ? (
      <div className="p-8 text-center text-ink-muted text-xs sm:text-sm">
        لا توجد فواتير إنتاجية في هذه الفترة
      </div>
    ) : (
      <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
        {technicians.map(t => (
          <div key={t.name} className="rounded-control border border-border-subtle bg-surface-muted p-3.5 space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <h4 className="font-bold text-ink text-sm break-words">{t.name}</h4>
              <span className="px-2.5 py-0.5 rounded-full bg-info-soft text-info-ink border border-info-soft font-bold text-xs tabular-nums flex-shrink-0">
                الوحدات: {t.unitCount}
              </span>
            </div>
            <div className="text-xs text-ink-muted">
              <span className="text-ink-muted font-bold me-1">التخصصات:</span>
              {Array.from(t.specialties).join('، ') || '--'}
            </div>
            {canViewFinancials && (
              <div className="pt-2 border-t border-border-subtle grid grid-cols-2 gap-2 text-xs">
                <div>
                  <div className="text-[11px] text-ink-muted">الإجمالي</div>
                  <div className="whitespace-nowrap font-mono tabular-nums font-black text-ink mt-0.5">
                    {formatCurrency(t.totalCost)} د.ل
                  </div>
                </div>
                <div>
                  <div className="text-[11px] text-ink-muted">متوسط/وحدة</div>
                  <div className="whitespace-nowrap font-mono tabular-nums font-bold text-ink mt-0.5">
                    {t.unitCount > 0 ? formatCurrency(t.totalCost / t.unitCount) : '0.00'} د.ل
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
