import React from 'react';
import { ArrowDown, ArrowUp, ChevronDown, ChevronUp, Eye, EyeOff, Plus, Trash2 } from 'lucide-react';
import type { EstimateMaterial, MasterItem } from '../../../../types';
import { formatCurrency } from '../../../../utils/formatters';
import type { SectionViewItem } from '../types';
import { computeSectionSubtotal, normalizeCalculatorText } from '../utils/costCalculatorMath';
import { Badge } from '../../../../components/ui/Badge';
import { Button, IconButton } from '../../../../components/ui/Button';
import { Input } from '../../../../components/ui/Field';

export interface CalculatorSectionsListProps {
  sections: SectionViewItem[];
  materials: EstimateMaterial[];
  masterItems: MasterItem[];
  expandedSections: Record<string, boolean>;
  inputRefs: React.MutableRefObject<Record<string | number, HTMLElement | null>>;
  onToggleSection: (id: string) => void;
  onAddMaterial: (worksOfId?: string) => void;
  onToggleVisibility: (id: number | string) => void;
  onUpdateMaterial: (id: number | string, field: keyof EstimateMaterial, value: string | number | boolean) => void;
  onMoveMaterial: (id: number | string, direction: 'up' | 'down') => void;
  onRemoveMaterial: (id: number | string) => void;
  onOpenMaterialModal: (matId: number | string, worksOfId: string) => void;
  onOpenPriceModal: (matId: number | string, price: number | string) => void;
}

export const CalculatorSectionsList: React.FC<CalculatorSectionsListProps> = ({
  sections,
  materials,
  masterItems,
  expandedSections,
  inputRefs,
  onToggleSection,
  onAddMaterial,
  onToggleVisibility,
  onUpdateMaterial,
  onMoveMaterial,
  onRemoveMaterial,
  onOpenMaterialModal,
  onOpenPriceModal,
}) => {
  const cellBtn =
    'w-full min-h-10 px-2.5 py-2 border rounded-control text-start transition-colors focus-visible:outline-2 focus-visible:outline-brand-primary';

  return (
    <div className="w-full 2xl:flex-1 min-w-0 space-y-4">
      {sections.map((w) => {
        const sectionMats = materials.filter((m) => m.worksOf === w.id);
        const sectionTotal = computeSectionSubtotal(materials, w.id);
        const expanded = Boolean(expandedSections[w.id]);

        return (
          <section
            key={w.id}
            id={`section-${w.id}`}
            aria-label={w.name}
            className="bg-surface-card border border-border-subtle rounded-card shadow-card overflow-hidden scroll-m-20"
          >
            <div className="flex flex-wrap justify-between items-center gap-2 bg-surface-muted px-3 py-2.5 border-b border-border-subtle">
              <button
                type="button"
                aria-expanded={expanded}
                onClick={() => onToggleSection(w.id)}
                className="flex items-center gap-2.5 min-w-0 rounded-control focus-visible:outline-2 focus-visible:outline-brand-primary"
              >
                <span className="w-8 h-8 shrink-0 flex items-center justify-center rounded-control bg-surface-card border border-border-subtle text-ink-muted">
                  {expanded ? (
                    <ChevronUp className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="w-4 h-4" aria-hidden="true" />
                  )}
                </span>
                <h3 className="font-bold text-ink text-base truncate">{w.name}</h3>
                {w.isDeleted && <Badge tone="danger">محذوف</Badge>}
                <Badge tone="neutral">
                  <span className="tabular-nums whitespace-nowrap">{formatCurrency(sectionTotal)}</span>
                </Badge>
              </button>
              <Button variant="soft" size="sm" icon={Plus} onClick={() => onAddMaterial(w.id)}>
                إضافة مادة (سطر)
              </Button>
            </div>

            {expanded && (
              <div className="relative overflow-x-auto">
                <table className="w-full text-start text-sm min-w-[46rem]">
                  <thead className="text-ink-muted text-xs border-b border-border-subtle">
                    <tr>
                      <th scope="col" className="p-2.5 w-8 text-center font-medium">
                        #
                      </th>
                      <th scope="col" className="p-2 w-11 text-center font-medium" title="إظهار/إخفاء في المواصفات">
                        <Eye className="w-4 h-4 mx-auto" aria-hidden="true" />
                        <span className="sr-only">إظهار في الطباعة</span>
                      </th>
                      <th scope="col" className="p-2 w-48 text-start font-medium">
                        البند (وصف العمل)
                      </th>
                      <th scope="col" className="p-2 text-start font-medium min-w-36">
                        البيان / اسم المادة
                      </th>
                      <th scope="col" className="p-2 w-20 text-center font-medium">
                        الوحدة
                      </th>
                      <th scope="col" className="p-2 w-20 text-center font-medium">
                        الكمية
                      </th>
                      <th scope="col" className="p-2 w-24 text-center font-medium">
                        سعر الوحدة
                      </th>
                      <th scope="col" className="p-2 w-24 text-center font-medium">
                        الإجمالي
                      </th>
                      <th scope="col" className="p-2 w-[4.5rem]">
                        <span className="sr-only">إجراءات</span>
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {sectionMats.map((mat, idx) => {
                      const isLockedMasterItem =
                        masterItems.some(
                          (i) =>
                            i.worksOfId === mat.worksOf &&
                            normalizeCalculatorText(i.name) === normalizeCalculatorText(mat.itemName || ''),
                        ) && (mat.itemName || '').trim() !== '';
                      const hidden = mat.isVisible === false;
                      const n = idx + 1;

                      return (
                        <tr
                          key={mat.id}
                          className={`align-top transition-colors ${
                            hidden
                              ? 'opacity-45 bg-surface-muted'
                              : !mat.name
                                ? 'bg-surface-muted/50'
                                : 'hover:bg-surface-muted/50'
                          }`}
                        >
                          <td className="p-1.5 pt-4 text-center text-ink-muted text-xs tabular-nums">{n}</td>
                          <td className="p-1.5 text-center">
                            <IconButton
                              icon={hidden ? EyeOff : Eye}
                              label={hidden ? `إظهار السطر ${n} في الطباعة` : `إخفاء السطر ${n} من الطباعة`}
                              aria-pressed={!hidden}
                              onClick={() => onToggleVisibility(mat.id)}
                              className={hidden ? '' : 'text-brand-ink'}
                            />
                          </td>
                          <td className="p-1.5">
                            <textarea
                              ref={(el) => {
                                inputRefs.current[mat.id] = el;
                              }}
                              aria-label={`وصف العمل للسطر ${n}`}
                              placeholder="اكتب وصف المادة..."
                              className={`w-full min-h-10 px-2.5 py-2 rounded-control outline-none resize-none overflow-hidden leading-snug text-sm font-medium text-ink ${
                                isLockedMasterItem
                                  ? 'bg-transparent cursor-default'
                                  : 'bg-surface-card border border-border-strong focus:ring-2 focus:ring-brand-soft-strong focus:border-brand-primary'
                              }`}
                              rows={1}
                              value={mat.itemName || ''}
                              readOnly={isLockedMasterItem}
                              onChange={(e) => {
                                e.target.style.height = 'auto';
                                e.target.style.height = `${e.target.scrollHeight}px`;
                                onUpdateMaterial(mat.id, 'itemName', e.target.value);
                              }}
                            />
                          </td>
                          <td className="p-1.5">
                            <button
                              type="button"
                              onClick={() => onOpenMaterialModal(mat.id, w.id)}
                              className={`${cellBtn} whitespace-pre-wrap leading-snug ${
                                !mat.name
                                  ? 'text-ink-muted border-dashed border-border-strong hover:border-brand-primary'
                                  : 'bg-surface-card border-border-strong text-ink font-semibold hover:border-brand-primary'
                              }`}
                            >
                              {mat.name || mat.fullName || 'اضغط لاختيار المادة...'}
                            </button>
                          </td>
                          <td className="p-1.5">
                            <Input
                              type="text"
                              aria-label={`وحدة السطر ${n}`}
                              disabled={!mat.name}
                              className="text-center px-1!"
                              value={mat.unit || ''}
                              onChange={(e) => onUpdateMaterial(mat.id, 'unit', e.target.value)}
                            />
                          </td>
                          <td className="p-1.5">
                            <Input
                              id={`mat-qty-${mat.id}`}
                              type="number"
                              min="1"
                              dir="ltr"
                              aria-label={`كمية السطر ${n}`}
                              disabled={!mat.name}
                              className="text-center px-1! tabular-nums"
                              value={mat.qty}
                              onChange={(e) => onUpdateMaterial(mat.id, 'qty', e.target.value)}
                            />
                          </td>
                          <td className="p-1.5">
                            <button
                              type="button"
                              disabled={!mat.name}
                              aria-label={`تعديل سعر السطر ${n}: ${mat.price}`}
                              onClick={() => onOpenPriceModal(mat.id, mat.price)}
                              className={`${cellBtn} text-center font-semibold tabular-nums disabled:opacity-50 disabled:cursor-not-allowed ${
                                !mat.name
                                  ? 'border-border-subtle text-ink-muted'
                                  : 'bg-brand-soft border-border-strong text-ink hover:border-brand-primary'
                              }`}
                            >
                              {mat.price}
                            </button>
                          </td>
                          <td className="p-1.5 pt-4 text-center font-semibold text-ink tabular-nums whitespace-nowrap">
                            {formatCurrency(Number(mat.qty || 0) * Number(mat.price || 0))}
                          </td>
                          <td className="p-1.5">
                            <div className="flex items-center justify-center gap-0.5">
                              <div className="flex flex-col">
                                <IconButton
                                  icon={ArrowUp}
                                  label={`نقل السطر ${n} للأعلى`}
                                  size="sm"
                                  onClick={() => onMoveMaterial(mat.id, 'up')}
                                />
                                <IconButton
                                  icon={ArrowDown}
                                  label={`نقل السطر ${n} للأسفل`}
                                  size="sm"
                                  onClick={() => onMoveMaterial(mat.id, 'down')}
                                />
                              </div>
                              <IconButton
                                icon={Trash2}
                                label={`حذف السطر ${n}`}
                                disabled={materials.length === 1}
                                onClick={() => onRemoveMaterial(mat.id)}
                                className="hover:text-danger-ink hover:bg-danger-soft"
                              />
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {sectionMats.length === 0 && (
                      <tr>
                        <td colSpan={9} className="p-4 text-center text-sm text-ink-muted">
                          لم يتم إضافة بنود في هذا القسم بعد.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
};
