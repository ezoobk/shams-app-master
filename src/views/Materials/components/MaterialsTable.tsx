import React from 'react';
import { ArrowDown, ArrowUp, Check, ClipboardList, Edit, Package, Tags, Trash2, X } from 'lucide-react';
import { CompositeBadge } from './CompositeBadge';
import { MaterialDetailBadges } from './MaterialDetailBadges';
import type { MasterMaterial, WorksOf } from '../../../types';
import { formatCurrency } from '../../../utils/formatters';
import { UnitSelect } from '../../../components/ui/UnitSelect';
import { IconButton } from '../../../components/ui/Button';
import { Badge } from '../../../components/ui/Badge';
import { Input } from '../../../components/ui/Field';
import { useInventory } from '../../../context/InventoryContext';
import { AvailableNote } from '../../Inventory/StockBadge';
import { WorkTagChips } from './WorkTagChips';

export type MaterialSortKey = 'id' | 'name' | 'shortName' | 'unit' | 'defaultPrice';

interface MaterialEditForm {
  name: string;
  shortName: string;
  price: string | number;
  unit: string;
  unitCode: string | null;
}

interface MaterialsTableProps {
  materials: MasterMaterial[];
  worksOf: WorksOf[];
  sortConfig: { key: MaterialSortKey | null; direction: 'asc' | 'desc' };
  onRequestSort: (key: MaterialSortKey) => void;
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

/** Sortable table displaying raw materials with inline editing and work-section tagging. */
export const MaterialsTable: React.FC<MaterialsTableProps> = ({
  materials,
  worksOf,
  sortConfig,
  onRequestSort,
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
  const sortHeader = (key: MaterialSortKey, label: string, className = '') => {
    const active = sortConfig.key === key;
    const Icon = active && sortConfig.direction === 'desc' ? ArrowDown : ArrowUp;
    return (
      <th
        className={`px-3 py-3 font-bold ${className}`}
        aria-sort={active ? (sortConfig.direction === 'asc' ? 'ascending' : 'descending') : 'none'}
      >
        <button
          type="button"
          onClick={() => onRequestSort(key)}
          className="group inline-flex items-center gap-1 rounded-control hover:text-ink focus-visible:outline-2 focus-visible:outline-brand-primary"
        >
          {label}
          <Icon className={`w-3.5 h-3.5 ${active ? 'text-brand-primary' : 'opacity-30 group-hover:opacity-70'}`} aria-hidden="true" />
        </button>
      </th>
    );
  };

  return (
    <div className="overflow-x-auto w-full">
      <table className="w-full text-start text-sm">
        <thead className="bg-surface-muted text-ink-muted border-b border-border-subtle">
          <tr>
            {sortHeader('id', '#', 'w-16 text-center')}
            {sortHeader('name', 'الاسم الكامل للمادة')}
            {sortHeader('shortName', 'الاسم المختصر', 'w-40 text-center')}
            {sortHeader('unit', 'الوحدة', 'w-36 text-center')}
            {sortHeader('defaultPrice', 'السعر الافتراضي', 'w-44 text-center')}
            {stock.enabled && <th className="px-3 py-3 font-bold w-36 text-center">الرصيد</th>}
            <th className="px-3 py-3 font-bold w-48 text-center">الإجراءات</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border-subtle">
          {materials.map((mm, idx) => {
            const editing = editingId === mm.id;
            const tagging = taggingId === mm.id;
            return (
              <React.Fragment key={mm.id}>
                <tr className={editing ? 'bg-brand-soft/40' : 'hover:bg-surface-muted/60'}>
                  <td className="px-3 py-3 text-center text-ink-muted font-mono tabular-nums">{idx + 1}</td>
                  <td className="px-3 py-3">
                    {editing ? (
                      <Input
                        type="text"
                        aria-label="الاسم الكامل للمادة"
                        value={editForm.name}
                        onChange={(e) => setEditForm((prev) => ({ ...prev, name: e.target.value }))}
                      />
                    ) : (
                      <span className="font-bold text-ink inline-flex flex-wrap items-center gap-2">
                        {mm.name}
                        <CompositeBadge material={mm} />
                        <MaterialDetailBadges material={mm} categoryName={categoryNames.get(mm.categoryId ?? '')} />
                      </span>
                    )}
                  </td>
                  <td className="px-3 py-3 text-center">
                    {editing ? (
                      <Input
                        type="text"
                        aria-label="الاسم المختصر"
                        className="text-center"
                        placeholder="اختياري"
                        value={editForm.shortName || ''}
                        onChange={(e) => setEditForm((prev) => ({ ...prev, shortName: e.target.value }))}
                      />
                    ) : mm.shortName ? (
                      <Badge tone="neutral">{mm.shortName}</Badge>
                    ) : (
                      <span className="text-ink-muted">—</span>
                    )}
                  </td>
                  <td className="px-3 py-3 text-center">
                    {editing ? (
                      <UnitSelect className="w-full" unit={editForm.unit} unitCode={editForm.unitCode} onChange={(u) => setEditForm((prev) => ({ ...prev, ...u }))} />
                    ) : (
                      <span className="text-ink">{mm.unit || '—'}</span>
                    )}
                  </td>
                  <td className="px-3 py-3 text-center">
                    {editing ? (
                      <Input
                        type="number"
                        aria-label="السعر الافتراضي"
                        dir="ltr"
                        className="text-center"
                        value={editForm.price}
                        onChange={(e) => setEditForm((prev) => ({ ...prev, price: e.target.value }))}
                      />
                    ) : (
                      <>
                        <span className="font-bold text-ink tabular-nums" dir="ltr">
                          {formatCurrency(mm.defaultPrice)}
                        </span>
                        {(mm.priceTiers?.length ?? 0) > 0 && (
                          <span className="block text-xs font-bold text-brand-ink">{mm.priceTiers!.length} درجات سعر</span>
                        )}
                      </>
                    )}
                  </td>
                  {stock.enabled && (
                    <td className="px-3 py-3 text-center">
                      {stock.availableOf(mm.id) === null ? <span className="text-ink-muted">—</span> : <AvailableNote available={stock.availableOf(mm.id)} unit={mm.unit} />}
                    </td>
                  )}
                  <td className="px-3 py-3">
                    {editing ? (
                      <div className="flex gap-1 justify-center">
                        <IconButton icon={Check} size="sm" variant="primary" label="حفظ التعديل" onClick={() => onSaveEdit(mm.id)} />
                        <IconButton icon={X} size="sm" variant="secondary" label="إلغاء التعديل" onClick={onCancelEdit} />
                      </div>
                    ) : (
                      <div className="flex gap-1 justify-center">
                        {canEdit && (
                          <>
                            <IconButton
                              icon={Package}
                              size="sm"
                              variant={tagging ? 'primary' : 'ghost'}
                              label={`ربط ${mm.name} بأقسام العمل`}
                              aria-expanded={tagging}
                              onClick={() => setTaggingId(tagging ? null : mm.id)}
                            />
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
                    )}
                  </td>
                </tr>
                {tagging && (
                  <tr className="bg-brand-soft/40">
                    <td colSpan={stock.enabled ? 7 : 6} className="px-4 py-3">
                      <WorkTagChips
                        worksOf={worksOf}
                        selectedIds={mm.worksOfIds ?? []}
                        onToggle={(workId) => onToggleTag(mm.id, workId)}
                        label={`ربط المادة «${mm.name}» بأقسام العمل:`}
                      />
                    </td>
                  </tr>
                )}
              </React.Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};
