import React from 'react';
import { List, Trash2 } from 'lucide-react';
import type { EstimateMaterial } from '../../../../types';
import { formatCurrency } from '../../../../utils/formatters';
import type { SectionViewItem } from '../types';
import { computeSectionSubtotal } from '../utils/costCalculatorMath';
import { IconButton } from '../../../../components/ui/Button';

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
    <nav
      aria-label="قائمة الأقسام"
      className="w-full 2xl:w-60 shrink-0 2xl:sticky 2xl:top-6 self-start bg-surface-card border border-border-subtle rounded-card shadow-card p-4"
    >
      <h3 className="font-bold text-ink mb-3 pb-2 flex items-center gap-2 border-b border-border-subtle">
        <List className="w-5 h-5 text-brand-primary" aria-hidden="true" /> قائمة الأقسام
      </h3>
      <ul className="grid gap-1.5 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-1 max-h-[80vh] overflow-y-auto">
        {sections.map((w) => {
          const sectionTotal = computeSectionSubtotal(materials, w.id);
          return (
            <li
              key={`nav-${w.id}`}
              className="flex items-center gap-1 rounded-control bg-surface-muted hover:bg-brand-soft transition-colors"
            >
              <button
                type="button"
                onClick={() => {
                  const el = document.getElementById(`section-${w.id}`);
                  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }}
                className="min-w-0 flex-1 flex items-center justify-between gap-2 ps-3 py-2 text-start rounded-control focus-visible:outline-2 focus-visible:outline-brand-primary"
              >
                <span className={`font-medium text-sm truncate ${w.isDeleted ? 'text-danger-ink' : 'text-ink'}`}>
                  {w.name}
                </span>
                <span className="text-xs font-semibold text-ink-muted whitespace-nowrap tabular-nums">
                  {formatCurrency(sectionTotal)}
                </span>
              </button>
              <IconButton
                icon={Trash2}
                label={`تفريغ القسم ${w.name}`}
                size="sm"
                className="shrink-0 hover:text-danger-ink hover:bg-danger-soft"
                onClick={() => onClearSection(w.id, w.name)}
              />
            </li>
          );
        })}
      </ul>
    </nav>
  );
};
