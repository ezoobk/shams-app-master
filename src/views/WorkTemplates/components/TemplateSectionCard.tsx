import React from 'react';
import { ArrowDown, ArrowUp, Trash2 } from 'lucide-react';
import { IconButton } from '../../../components/ui/Button';
import { Input, Select } from '../../../components/ui/Field';
import { Badge } from '../../../components/ui/Badge';
import type { MasterItem, MasterMaterial, WorkTemplateItem, WorkTemplateSection } from '../../../types';
import { sectionLibraryItems } from '../workTemplateUtils';

interface TemplateSectionCardProps {
  section: WorkTemplateSection;
  sectionName: string;
  index: number;
  count: number;
  masterItems: ReadonlyArray<MasterItem>;
  masterMaterials: ReadonlyArray<MasterMaterial>;
  canEdit: boolean;
  onMove: (direction: 'up' | 'down') => void;
  onRemove: () => void;
  onToggleItem: (masterItemId: string) => void;
  onChangeItem: (masterItemId: string, patch: Partial<WorkTemplateItem>) => void;
}

/** One stage of a template: its library items as a checklist, each with an optional starting material. */
export const TemplateSectionCard: React.FC<TemplateSectionCardProps> = ({
  section,
  sectionName,
  index,
  count,
  masterItems,
  masterMaterials,
  canEdit,
  onMove,
  onRemove,
  onToggleItem,
  onChangeItem,
}) => {
  const libraryItems = sectionLibraryItems(section.worksOfId, masterItems);
  const chosen = new Map((section.items || []).map((it) => [String(it.masterItemId), it] as const));
  const sectionMaterials = masterMaterials.filter((m) => m.worksOfIds?.includes(section.worksOfId));
  const otherMaterials = masterMaterials.filter((m) => !m.worksOfIds?.includes(section.worksOfId));
  const byName = (a: MasterMaterial, b: MasterMaterial) => a.name.localeCompare(b.name, 'ar');

  return (
    <li className="rounded-card border border-border-subtle bg-surface-card">
      <div className="flex items-center justify-between gap-2 px-3 py-2.5 border-b border-border-subtle bg-surface-muted/60 rounded-t-card">
        <div className="flex items-center gap-2 min-w-0">
          <span className="h-6 w-6 shrink-0 rounded-full bg-brand-soft text-brand-ink text-xs font-bold flex items-center justify-center tabular-nums">
            {index + 1}
          </span>
          <span className="font-bold text-ink truncate">{sectionName}</span>
          <Badge tone="neutral" className="tabular-nums">
            {chosen.size}/{libraryItems.length} بنود
          </Badge>
        </div>
        {canEdit && (
          <div className="flex gap-1 shrink-0">
            <IconButton icon={ArrowUp} size="sm" label={`تقديم مرحلة ${sectionName}`} disabled={index === 0} onClick={() => onMove('up')} />
            <IconButton icon={ArrowDown} size="sm" label={`تأخير مرحلة ${sectionName}`} disabled={index === count - 1} onClick={() => onMove('down')} />
            <IconButton icon={Trash2} size="sm" variant="danger" label={`إزالة ${sectionName} من القالب`} onClick={onRemove} />
          </div>
        )}
      </div>

      {libraryItems.length === 0 ? (
        <p className="px-3 py-3 text-sm text-ink-muted">
          لا توجد بنود لهذا القسم في المكتبة. يبقى مرحلة متابعة فقط في أمر التصنيع.
        </p>
      ) : (
        <ul className="divide-y divide-border-subtle">
          {libraryItems.map((item) => {
            const picked = chosen.get(String(item.id));
            const checkboxId = `tpl-${section.worksOfId}-${item.id}`;
            const materialValue = picked?.defaultMaterialId == null ? '' : String(picked.defaultMaterialId);
            return (
              <li key={item.id} className="px-3 py-2 flex flex-col md:flex-row md:items-center gap-2">
                <label htmlFor={checkboxId} className="flex items-center gap-2 md:w-48 shrink-0 cursor-pointer">
                  <input
                    id={checkboxId}
                    type="checkbox"
                    className="h-4 w-4 accent-brand-primary"
                    checked={Boolean(picked)}
                    disabled={!canEdit}
                    onChange={() => onToggleItem(String(item.id))}
                  />
                  <span className={picked ? 'font-semibold text-ink' : 'text-ink-muted line-through'}>{item.name}</span>
                </label>
                {picked && (
                  <div className="flex flex-1 gap-2 min-w-0">
                    <Select
                      aria-label={`المادة الافتراضية لبند ${item.name}`}
                      className="flex-1 min-w-0 text-sm"
                      value={materialValue}
                      disabled={!canEdit}
                      onChange={(e) =>
                        onChangeItem(String(item.id), {
                          defaultMaterialId: e.target.value || null,
                          defaultQty: e.target.value ? picked.defaultQty || 1 : 0,
                        })
                      }
                    >
                      <option value="">بدون مادة افتراضية</option>
                      {sectionMaterials.length > 0 && (
                        <optgroup label={`مواد ${sectionName}`}>
                          {[...sectionMaterials].sort(byName).map((m) => (
                            <option key={m.id} value={String(m.id)}>
                              {m.name}
                            </option>
                          ))}
                        </optgroup>
                      )}
                      {otherMaterials.length > 0 && (
                        <optgroup label="مواد أخرى">
                          {[...otherMaterials].sort(byName).map((m) => (
                            <option key={m.id} value={String(m.id)}>
                              {m.name}
                            </option>
                          ))}
                        </optgroup>
                      )}
                    </Select>
                    <Input
                      type="number"
                      min={0}
                      step="any"
                      inputMode="decimal"
                      aria-label={`الكمية الافتراضية لبند ${item.name}`}
                      className="w-24 text-sm tabular-nums"
                      value={materialValue ? String(picked.defaultQty ?? 0) : ''}
                      placeholder="الكمية"
                      disabled={!canEdit || !materialValue}
                      onChange={(e) => onChangeItem(String(item.id), { defaultQty: Number(e.target.value) || 0 })}
                    />
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </li>
  );
};
