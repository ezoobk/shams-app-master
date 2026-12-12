import React from 'react';
import { LayoutTemplate, Layers } from 'lucide-react';
import { Modal } from '../../../../components/ui/Modal';
import { Badge } from '../../../../components/ui/Badge';
import type { WorkTemplate, WorksOf } from '../../../../types';

export interface TemplatePickerModalProps {
  templates: WorkTemplate[];
  worksOf: WorksOf[];
  onPick: (template: WorkTemplate | null) => void;
}

/** "Start from which template?" when a new estimate is opened and the company has templates. */
export const TemplatePickerModal: React.FC<TemplatePickerModalProps> = ({ templates, worksOf, onPick }) => {
  const sectionNames = (t: WorkTemplate) =>
    (t.sections || [])
      .map((s) => worksOf.find((w) => String(w.id) === String(s.worksOfId))?.name)
      .filter(Boolean)
      .join(' ← ');

  const option =
    'w-full text-start rounded-card border border-border-subtle bg-surface-card p-3 hover:border-brand-primary hover:bg-brand-soft/40 transition-colors focus-visible:outline-2 focus-visible:outline-brand-primary';

  return (
    <Modal
      isOpen
      onClose={() => onPick(null)}
      size="lg"
      title="من أي قالب تبدأ التقدير؟"
      description="القالب يحمّل مراحل هذا النوع من العمل وبنوده وموادّه المعتادة فقط. يمكنك إضافة أقسام أخرى لاحقاً."
    >
      <ul className="space-y-2">
        {templates.map((t) => (
          <li key={t.id}>
            <button type="button" className={option} onClick={() => onPick(t)}>
              <span className="flex items-center gap-2">
                <LayoutTemplate className="w-4 h-4 text-brand-primary shrink-0" aria-hidden="true" />
                <span className="font-bold text-ink">{t.name}</span>
                <Badge tone="neutral" className="tabular-nums">
                  {(t.sections || []).length} مراحل
                </Badge>
              </span>
              <span className="block mt-1 text-xs text-ink-muted truncate">{sectionNames(t)}</span>
            </button>
          </li>
        ))}
        <li>
          <button type="button" className={option} onClick={() => onPick(null)}>
            <span className="flex items-center gap-2">
              <Layers className="w-4 h-4 text-ink-muted shrink-0" aria-hidden="true" />
              <span className="font-bold text-ink">بدون قالب</span>
            </span>
            <span className="block mt-1 text-xs text-ink-muted">كل أقسام الشركة وبنودها، كما هو معتاد.</span>
          </button>
        </li>
      </ul>
    </Modal>
  );
};
