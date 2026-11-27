import React from 'react';
import { List, Trash2 } from 'lucide-react';
import type { EstimateMaterial } from '../../../../types';
import { formatCurrency } from '../../../../utils/formatters';
import type { SectionViewItem } from '../types';
import { computeSectionSubtotal } from '../utils/costCalculatorMath';

export interface CalculatorSectionsSidebarProps {
  sections: SectionViewItem[];
  materials: EstimateMaterial[];
  onClearSection: (sectionId: string, sectionName: string) => void;
}

export const CalculatorSectionsSidebar: React.FC<CalculatorSectionsSidebarProps> = ({
  sections,
  materials,
  onClearSection,
}) => {
  return (
    <div className="w-full lg:w-1/4 sticky top-6 self-start bg-slate-50 border border-slate-200 rounded-lg p-4 shadow-sm">
      <h3 className="font-bold text-slate-800 mb-4 flex items-center gap-2 border-b border-slate-200 pb-2">
        <List className="w-5 h-5 text-blue-600" /> قائمة الأقسام
      </h3>
      <ul className="space-y-2 max-h-[80vh] overflow-y-auto ps-1">
        {sections.map((w) => {
          const sectionTotal = computeSectionSubtotal(materials, w.id);
          return (
            <li key={`nav-${w.id}`}>
              <div className="w-full p-3 rounded-md hover:bg-blue-50 border border-transparent hover:border-blue-100 transition-colors flex justify-between items-center group bg-white shadow-sm gap-2">
                <button
                  onClick={() => {
                    const el = document.getElementById(`section-${w.id}`);
                    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                  }}
                  className="min-w-0 flex-1 text-start outline-none"
                >
                  <span
                    className={`font-semibold text-sm truncate block ${
                      w.isDeleted ? 'text-red-500' : 'text-slate-700 group-hover:text-blue-700'
                    }`}
                  >
                    {w.name}
                  </span>
                </button>
                <div className="flex flex-shrink-0 items-center gap-1.5">
                  <span className="font-bold text-slate-600 text-xs bg-slate-50 px-2 py-1 rounded shadow-sm border border-slate-100 dir-ltr whitespace-nowrap tabular-nums">
                    {formatCurrency(sectionTotal)}
                  </span>
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onClearSection(w.id, w.name);
                    }}
                    className="opacity-0 group-hover:opacity-100 p-1 text-red-400 hover:text-red-600 hover:bg-red-50 rounded transition-all outline-none"
                    title="تفريغ القسم"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
};
