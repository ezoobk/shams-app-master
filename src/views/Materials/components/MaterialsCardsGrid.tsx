import React from 'react';
import { Check, ClipboardList, Edit, Package, Tags, Trash2, X } from 'lucide-react';
import type { MasterMaterial, WorksOf } from '../../../types';
import { formatCurrency } from '../../../utils/formatters';
import { UnitSelect } from '../../../components/ui/UnitSelect';
import { CompositeBadge } from './CompositeBadge';
import { MaterialDetailBadges } from './MaterialDetailBadges';
import { useInventory } from '../../../context/InventoryContext';
import { AvailableNote } from '../../Inventory/StockBadge';
import { WorkTagChips } from './WorkTagChips';
import { Card } from '../../../components/ui/Card';
import { Button, IconButton } from '../../../components/ui/Button';
import { Badge } from '../../../components/ui/Badge';
import { Input } from '../../../components/ui/Field';

interface MaterialEditForm {
  name: string;
  shortName: string;
  price: string | number;
  unit: string;
  unitCode: string | null;
}

interface MaterialsCardsGridProps {
  materials: MasterMaterial[];
  worksOf: WorksOf[];
  editingId: string | number | null;
  editForm: MaterialEditForm;
  setEditForm: React.Dispatch<React.SetStateAction<MaterialEditForm>>;
  taggingId: string | number | null;
  setTaggingId: React.Dispatch<React.SetStateAction<string | number | null>>;
  canEdit: boolean;
  canDelete: boolean;
  onSaveEdit: (id: string | number) => void;
  onCancelEdit: () => void;
  onStartEdit: (mat: MasterMaterial) => void;
  onDelete: (mat: MasterMaterial) => void;
  onToggleTag: (matId: string | number, workId: string) => void;
  onEditTiers: (mat: MasterMaterial) => void;
  onEditDetails: (mat: MasterMaterial) => void;
  categoryNames: ReadonlyMap<string, string>;
}

/** Responsive mobile-friendly card grid for raw materials and work-section tagging. */
export const MaterialsCardsGrid: React.FC<MaterialsCardsGridProps> = ({
  materials,
  worksOf,
  editingId,
  editForm,
  setEditForm,
  taggingId,
  setTaggingId,
  canEdit,
  canDelete,
  onSaveEdit,
  onCancelEdit,
  onStartEdit,
  onDelete,
  onToggleTag,
  onEditTiers,
  onEditDetails,
  categoryNames,
}) => {
  const stock = useInventory();
  return (
    <div className="p-3 sm:p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4 bg-surface-app/60">
      {materials.map((mm, idx) => {
        const editing = editingId === mm.id;
        const tagging = taggingId === mm.id;
        return (
          <Card as="article" key={mm.id} className="flex flex-col">
            {editing ? (
              <div className="flex flex-col gap-2">
                <Input
                  type="text"
                  aria-label="الاسم الكامل للمادة"
                  value={editForm.name}
                  onChange={(e) => setEditForm((prev) => ({ ...prev, name: e.target.value }))}
                  placeholder="الاسم الكامل"
                />
                <div className="flex gap-2">
                  <Input
                    type="text"
                    aria-label="الاسم المختصر"
                    className="w-1/2"
                    placeholder="الاسم المختصر"
                    value={editForm.shortName || ''}
                    onChange={(e) => setEditForm((prev) => ({ ...prev, shortName: e.target.value }))}
                  />
                  <UnitSelect className="w-1/2" unit={editForm.unit} unitCode={editForm.unitCode} onChange={(u) => setEditForm((prev) => ({ ...prev, ...u }))} />
                </div>
                <Input
                  type="number"
                  aria-label="السعر الافتراضي"
                  dir="ltr"
                  value={editForm.price}
                  onChange={(e) => setEditForm((prev) => ({ ...prev, price: e.target.value }))}
                  placeholder="السعر"
                />
                <div className="flex gap-2 mt-2">
                  <Button icon={Check} size="sm" onClick={() => onSaveEdit(mm.id)} className="flex-1">
                    حفظ
                  </Button>
                  <IconButton icon={X} size="sm" variant="secondary" label="إلغاء التعديل" onClick={onCancelEdit} />
                </div>
              </div>
            ) : (
              <>
                <div className="flex justify-between items-start gap-2 mb-3 pb-3 border-b border-border-subtle">
                  <div className="min-w-0 flex-1">
                    <div className="flex items-start gap-2">
                      <span className="text-ink-muted font-mono tabular-nums text-xs shrink-0 mt-1">#{idx + 1}</span>
                      <h3 className="font-bold text-ink text-base leading-snug break-words min-w-0">{mm.name}</h3>
                    </div>
                    <div className="mt-1.5 ms-6 flex flex-wrap items-center gap-2">
                      <CompositeBadge material={mm} />
                      <MaterialDetailBadges material={mm} categoryName={categoryNames.get(mm.categoryId ?? '')} />
                    </div>
                  </div>
                  {mm.shortName && <Badge tone="neutral" className="shrink-0">{mm.shortName}</Badge>}
                </div>
                <div className="flex-1 space-y-2 mb-3">
                  <div className="flex justify-between items-center text-sm">
                    <span className="text-ink-muted font-bold">الوحدة</span>
                    <span className="text-ink">{mm.unit || '—'}</span>
                  </div>
                  {stock.availableOf(mm.id) !== null && (
                    <div className="flex justify-between items-center text-sm">
                      <span className="text-ink-muted font-bold">الرصيد</span>
                      <AvailableNote available={stock.availableOf(mm.id)} unit={mm.unit} />
                    </div>
                  )}
                  <div className="flex justify-between items-center text-sm bg-surface-muted px-3 py-2 rounded-control">
                    <span className="text-ink-muted font-bold">السعر الافتراضي</span>
                    <span className="font-bold text-ink tabular-nums" dir="ltr">
                      {formatCurrency(mm.defaultPrice)}
                    </span>
                  </div>
                  {(mm.priceTiers?.length ?? 0) > 0 && (
                    <span className="block text-xs font-bold text-brand-ink">{mm.priceTiers!.length} درجات سعر</span>
                  )}
                </div>
                <div className="flex items-center gap-2 pt-3 border-t border-border-subtle mt-auto">
                  {canEdit && (
                    <>
                      <Button
                        variant={tagging ? 'primary' : 'soft'}
                        size="sm"
                        icon={Package}
                        aria-expanded={tagging}
                        onClick={() => setTaggingId(tagging ? null : mm.id)}
                        className="flex-1"
                      >
                        ربط بالأقسام
                      </Button>
                      <IconButton icon={ClipboardList} size="sm" label={`بيانات ${mm.name}`} onClick={() => onEditDetails(mm)} />
                      <IconButton icon={Tags} size="sm" label={`أسعار ${mm.name} حسب الدرجة`} onClick={() => onEditTiers(mm)} />
                      <IconButton icon={Edit} size="sm" label={`تعديل ${mm.name}`} onClick={() => onStartEdit(mm)} />
                    </>
                  )}
                  {canDelete && (
                    <IconButton
                      icon={Trash2}
                      size="sm"
                      label={`حذف ${mm.name}`}
                      onClick={() => onDelete(mm)}
                      className="text-danger-ink hover:bg-danger-soft hover:text-danger-ink"
                    />
                  )}
                  {!canEdit && !canDelete && <span className="text-xs text-ink-muted">عرض فقط</span>}
                </div>
              </>
            )}
            {tagging && (
              <WorkTagChips
                className="mt-3 pt-3 border-t border-border-subtle"
                worksOf={worksOf}
                selectedIds={mm.worksOfIds ?? []}
                onToggle={(workId) => onToggleTag(mm.id, workId)}
                label="ربط بأقسام العمل:"
              />
            )}
          </Card>
        );
      })}
    </div>
  );
};
