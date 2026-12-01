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
          ? 'bg-rose-50 text-rose-700 border border-rose-200'
          : 'bg-amber-50 text-amber-700 border border-amber-200'
      }`}
    >
      {daysInStock !== null ? `${daysInStock} يوم` : '--'}
    </span>
  );

  return (
    <div className="bg-white rounded-2xl border border-slate-200 shadow-xs overflow-hidden">
      <div className="p-4 sm:p-5 border-b border-slate-100 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="font-black text-slate-900 text-base">المخزون الجاهز غير المباع (عمر التخزين)</h3>
          <p className="text-xs text-slate-500">الوحدات الجاهزة التي لم تصدر لها فاتورة بيع نهائية بعد</p>
        </div>
        <ReportsViewModeToggle viewMode={viewMode} onChange={onViewModeChange} />
      </div>

      {viewMode === 'table' ? (
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs sm:text-sm">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="p-3.5 font-bold">الرقم التسلسلي</th>
                <th className="p-3.5 font-bold">الوصف</th>
                <th className="p-3.5 font-bold">تاريخ الجاهزية</th>
                <th className="p-3.5 font-bold text-center">عمر البقاء</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {items.length === 0 ? (
                <tr>
                  <td colSpan={4} className="p-8 text-center text-slate-400">
                    لا يوجد مخزون جاهز غير مباع في هذه الفترة
                  </td>
                </tr>
              ) : (
                visibleItems.map((it, i) => (
                  <tr key={`${it.woId}-${it.serialNumber}-${i}`} className="hover:bg-slate-50">
                    <td className="p-3.5 font-mono tabular-nums font-bold text-blue-700">{it.serialNumber}</td>
                    <td className="p-3.5 font-bold text-slate-800">{it.desc}</td>
                    <td className="p-3.5 font-mono tabular-nums text-xs text-slate-500">{it.readyDate}</td>
                    <td className="p-3.5 text-center">{renderAgingBadge(it.daysInStock)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      ) : visibleItems.length === 0 ? (
        <div className="p-8 text-center text-slate-400 text-xs sm:text-sm">
          لا يوجد مخزون جاهز غير مباع في هذه الفترة
        </div>
      ) : (
        <div className="p-4 grid grid-cols-1 sm:grid-cols-2 gap-3">
          {visibleItems.map((it, i) => (
            <div key={`${it.woId}-${it.serialNumber}-${i}`} className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono tabular-nums font-bold text-blue-700 text-sm">{it.serialNumber}</span>
                {renderAgingBadge(it.daysInStock)}
              </div>
              <div className="font-bold text-slate-800 text-xs sm:text-sm break-words">{it.desc}</div>
              <div className="pt-1.5 border-t border-slate-200/70 flex items-center justify-between text-xs text-slate-500">
                <span>تاريخ الجاهزية</span>
                <span className="font-mono tabular-nums font-bold text-slate-700">{it.readyDate}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
