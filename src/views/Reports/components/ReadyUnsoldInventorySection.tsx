import React from 'react';
import type { ResponsiveViewMode } from '../../../hooks/useResponsiveViewMode';
import { ReportsViewModeToggle } from './ReportsViewModeToggle';

export interface ReadyUnsoldItemRow {
  woId: string;
  desc: string;
  serialNumber: string;
  chassis: string;
  readyDate: string;
  daysInStock: number | null;
}

interface ReadyUnsoldInventorySectionProps {
  items: ReadyUnsoldItemRow[];
  viewMode: ResponsiveViewMode;
  onViewModeChange: (mode: ResponsiveViewMode) => void;
}

/** Ready unsold inventory aging table and mobile-friendly cards view. */
export const ReadyUnsoldInventorySection: React.FC<ReadyUnsoldInventorySectionProps> = ({
  items,
  viewMode,
  onViewModeChange,
}) => {
  const visibleItems = items.slice(0, 20);

  const renderAgingBadge = (daysInStock: number | null) => (
    <span
      className={`px-2 py-0.5 rounded-full text-xs font-bold tabular-nums ${
        (daysInStock || 0) >= 30
          ? 'bg-danger-soft text-danger-ink border border-danger-soft'
          : 'bg-warning-soft text-warning-ink border border-warning-soft'
      }`}
    >
      {daysInStock !== null ? `${daysInStock} يوم` : '--'}
    </span>
  );

  return (
    <div className="bg-surface-card rounded-card border border-border-subtle shadow-card overflow-hidden">
      <div className="p-4 sm:p-5 border-b border-border-subtle flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-black text-ink text-base">المخزون الجاهز غير المباع (عمر التخزين)</h3>
          <p className="text-xs text-ink-muted">الوحدات الجاهزة التي لم تصدر لها فاتورة بيع نهائية بعد</p>
        </div>
        <ReportsViewModeToggle viewMode={viewMode} onChange={onViewModeChange} />
      </div>

      {viewMode === 'table' ? (
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs sm:text-sm">
            <thead className="bg-surface-muted text-ink-muted border-b border-border-subtle">
              <tr>
                <th className="p-3.5 font-bold">الرقم التسلسلي</th>
                <th className="p-3.5 font-bold">الوصف</th>
                <th className="p-3.5 font-bold">تاريخ الجاهزية</th>
                <th className="p-3.5 font-bold text-center">عمر البقاء</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {items.length === 0 ? (
                <tr>
                  <td colSpan={4} className="p-8 text-center text-ink-muted">
                    لا يوجد مخزون جاهز غير مباع في هذه الفترة
                  </td>
                </tr>
              ) : (
                visibleItems.map((it, i) => (
                  <tr key={`${it.woId}-${it.serialNumber}-${i}`} className="hover:bg-surface-muted">
                    <td className="whitespace-nowrap p-3.5 font-mono tabular-nums font-bold text-brand-ink">{it.serialNumber}</td>
                    <td className="p-3.5 font-bold text-ink">{it.desc}</td>
                    <td className="whitespace-nowrap p-3.5 font-mono tabular-nums text-xs text-ink-muted">{it.readyDate}</td>
                    <td className="p-3.5 text-center">{renderAgingBadge(it.daysInStock)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : visibleItems.length === 0 ? (
        <div className="p-8 text-center text-ink-muted text-xs sm:text-sm">
          لا يوجد مخزون جاهز غير مباع في هذه الفترة
        </div>
      ) : (
        <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {visibleItems.map((it, i) => (
            <div key={`${it.woId}-${it.serialNumber}-${i}`} className="rounded-control border border-border-subtle bg-surface-muted p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="whitespace-nowrap font-mono tabular-nums font-bold text-brand-ink text-sm">{it.serialNumber}</span>
                {renderAgingBadge(it.daysInStock)}
              </div>
              <div className="font-bold text-ink text-xs sm:text-sm break-words">{it.desc}</div>
              <div className="pt-1.5 border-t border-border-subtle flex items-center justify-between text-xs text-ink-muted">
                <span>تاريخ الجاهزية</span>
                <span className="whitespace-nowrap font-mono tabular-nums font-bold text-ink">{it.readyDate}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
