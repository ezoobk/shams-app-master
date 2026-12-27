import React, { useState } from 'react';
import { Layers, Plus } from 'lucide-react';
import { Button } from '../../../../components/ui/Button';
import { Select } from '../../../../components/ui/Field';
import type { WorksOf } from '../../../../types';

export interface CalculatorSectionsBarProps {
  /** This estimate's own section list; null when it follows every company section (nothing to show). */
  sectionIds: string[] | null;
  worksOf: WorksOf[];
  onAddSection: (worksOfId: string) => void;
}

/** For an estimate limited to some sections: how many it has, and adding another one from the library. */
export const CalculatorSectionsBar: React.FC<CalculatorSectionsBarProps> = ({ sectionIds, worksOf, onAddSection }) => {
  const [toAdd, setToAdd] = useState('');
  if (!sectionIds) return null;
  const available = worksOf.filter((w) => !sectionIds.includes(String(w.id)));

  return (
    <div data-guide="calc-sections-bar" className="flex flex-col lg:flex-row lg:items-center gap-3 bg-surface-card border border-border-subtle rounded-card shadow-card px-4 py-3">
      <div className="flex items-center gap-2 min-w-0 flex-1">
        <Layers className="w-5 h-5 text-brand-primary shrink-0" aria-hidden="true" />
        <span className="text-sm text-ink">
          أقسام هذا التقدير: <span className="font-bold tabular-nums">{sectionIds.length}</span>
          <span className="text-ink-muted"> من {worksOf.length}</span>
        </span>
      </div>
      <div className="flex gap-2 lg:w-96">
        <Select
          aria-label="قسم من المكتبة لإضافته إلى هذا التقدير"
          className="flex-1 min-w-0 text-sm"
          value={toAdd}
          disabled={available.length === 0}
          onChange={(e) => setToAdd(e.target.value)}
        >
          <option value="">{available.length === 0 ? 'كل الأقسام مضافة' : 'إضافة قسم لهذا التقدير…'}</option>
          {available.map((w) => (
            <option key={w.id} value={w.id}>
              {w.name}
            </option>
          ))}
        </Select>
        <Button
          size="sm"
          variant="soft"
          icon={Plus}
          disabled={!toAdd}
          onClick={() => {
            onAddSection(toAdd);
            setToAdd('');
          }}
        >
          إضافة
        </Button>
      </div>
    </div>
  );
};
