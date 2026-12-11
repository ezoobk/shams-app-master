import React from 'react';
import { Check } from 'lucide-react';
import type { WorksOf } from '../../../types';

interface WorkTagChipsProps {
  worksOf: WorksOf[];
  selectedIds: string[];
  onToggle: (workId: string) => void;
  label: React.ReactNode;
  className?: string;
}

/** Toggle pills that link a material to the work sections it belongs to. */
export const WorkTagChips: React.FC<WorkTagChipsProps> = ({ worksOf, selectedIds, onToggle, label, className = '' }) => (
  <div className={`flex flex-col gap-2 ${className}`}>
    <span className="text-sm font-bold text-ink">{label}</span>
    {worksOf.length === 0 ? (
      <span className="text-sm text-ink-muted">لا توجد أقسام أعمال بعد. أضفها من تبويب «أنواع الأعمال والبنود الرئيسية».</span>
    ) : (
      <div className="flex flex-wrap gap-2">
        {worksOf.map((w) => {
          const on = selectedIds.includes(w.id);
          return (
            <button
              key={w.id}
              type="button"
              aria-pressed={on}
              onClick={() => onToggle(w.id)}
              className={`h-8 px-3 rounded-full text-xs font-bold border inline-flex items-center gap-1.5 transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary ${
                on ? 'bg-brand-primary text-white border-brand-primary' : 'bg-surface-card text-ink-muted border-border-strong hover:border-brand-primary hover:text-ink'
              }`}
            >
              {on && <Check className="w-3.5 h-3.5" aria-hidden="true" />}
              {w.name}
            </button>
          );
        })}
      </div>
    )}
  </div>
);
