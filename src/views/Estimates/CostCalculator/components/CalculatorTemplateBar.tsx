import React, { useState } from 'react';
import { LayoutTemplate, Plus, RefreshCw } from 'lucide-react';
import { Badge } from '../../../../components/ui/Badge';
import { Button } from '../../../../components/ui/Button';
import { Select } from '../../../../components/ui/Field';
import type { WorkTemplate, WorksOf } from '../../../../types';

export interface CalculatorTemplateBarProps {
  template: WorkTemplate | undefined;
  /** Set when the estimate keeps its own section list (built from a template). */
  sectionIds: string[];
  worksOf: WorksOf[];
  canUpdateRecipe: boolean;
  isOutdated: boolean;
  onAddSection: (worksOfId: string) => void;
  onUpdateRecipe: () => void;
}

/** For an estimate built from a work template: which template, update its recipe, add a library section. */
export const CalculatorTemplateBar: React.FC<CalculatorTemplateBarProps> = ({
  template,
  sectionIds,
  worksOf,
  canUpdateRecipe,
  isOutdated,
  onAddSection,
  onUpdateRecipe,
}) => {
  const [toAdd, setToAdd] = useState('');
  const available = worksOf.filter((w) => !sectionIds.includes(String(w.id)));

  return (
    <div className="flex flex-col lg:flex-row lg:items-center gap-3 bg-surface-card border border-border-subtle rounded-card shadow-card px-4 py-3">
      <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
        <LayoutTemplate className="w-5 h-5 text-brand-primary shrink-0" aria-hidden="true" />
        <span className="text-sm text-ink-muted">القالب:</span>
        <span className="font-bold text-ink">{template ? template.name : 'قالب محذوف'}</span>
        {template && template.isActive === false && <Badge tone="warning">موقوف</Badge>}
        {isOutdated && <Badge tone="warning">يوجد تحديث للقالب</Badge>}
        {canUpdateRecipe && (
          <Button size="sm" variant={isOutdated ? 'primary' : 'secondary'} icon={RefreshCw} onClick={onUpdateRecipe}>
            تحديث الوصفة
          </Button>
        )}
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
