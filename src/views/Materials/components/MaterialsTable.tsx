import React from 'react';
import { ArrowDown, ArrowUp, Check, Edit, Package, Tags, Trash2, X } from 'lucide-react';
import { CompositeBadge } from './CompositeBadge';
import type { MasterMaterial, WorksOf } from '../../../types';
import { formatCurrency } from '../../../utils/formatters';
import { UnitSelect } from '../../../components/ui/UnitSelect';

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
}) => {
  const renderSortIcon = (key: MaterialSortKey) => {
    if (sortConfig.key !== key) {
      return (
        <span className="opacity-30 group-hover:opacity-60 inline-block align-middle ms-1">
          <ArrowUp className="w-3.5 h-3.5" />
        </span>
      );
    }
    return sortConfig.direction === 'asc' ? (
      <ArrowUp className="w-3.5 h-3.5 text-blue-600 inline-block align-middle ms-1" />
    ) : (
      <ArrowDown className="w-3.5 h-3.5 text-blue-600 inline-block align-middle ms-1" />
    );
  };

  return (
    <div className="overflow-x-auto w-full bg-white">
      <table className="w-full text-start text-sm">
        <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
          <tr>
            <th className="p-4 w-16 text-center cursor-pointer group select-none" onClick={() => onRequestSort('id')}>
              # {renderSortIcon('id')}
            </th>
            <th className="p-4 cursor-pointer group select-none" onClick={() => onRequestSort('name')}>
              الاسم الكامل للمادة {renderSortIcon('name')}
            </th>
            <th className="p-4 w-40 text-center cursor-pointer group select-none" onClick={() => onRequestSort('shortName')}>
              الاسم المختصر {renderSortIcon('shortName')}
            </th>
            <th className="p-4 w-32 text-center cursor-pointer group select-none" onClick={() => onRequestSort('unit')}>
              الوحدة {renderSortIcon('unit')}
            </th>
            <th className="p-4 w-48 text-center cursor-pointer group select-none" onClick={() => onRequestSort('defaultPrice')}>
              السعر الافتراضي {renderSortIcon('defaultPrice')}
            </th>
            <th className="p-4 w-48 text-center">إجراء</th>
          </tr>
        </thead>
        <tbody>
          {materials.map((mm, idx) => (
            <React.Fragment key={mm.id}>
              <tr className="border-b border-slate-100 hover:bg-slate-50 transition-colors">
                <td className="p-4 text-center text-slate-400 font-mono tabular-nums">{idx + 1}</td>
                <td className="p-4">
                  {editingId === mm.id ? (
                    <input
                      type="text"
                      className="w-full p-2 border border-blue-300 rounded outline-none"
                      value={editForm.name}
                      onChange={(e) => setEditForm((prev) => ({ ...prev, name: e.target.value }))}
                    />
                  ) : (
                    <span className="font-semibold text-slate-700 inline-flex flex-wrap items-center gap-2">
                      {mm.name}
                      <CompositeBadge material={mm} />
                    </span>
                  )}
                </td>
                <td className="p-4 text-center">
                  {editingId === mm.id ? (
                    <input
                      type="text"
                      className="w-full p-2 border border-blue-300 rounded outline-none text-center"
                      placeholder="اختياري"
                      value={editForm.shortName || ''}
                      onChange={(e) => setEditForm((prev) => ({ ...prev, shortName: e.target.value }))}
                    />
                  ) : (
                    <span className="font-semibold text-slate-600 bg-slate-100 px-2 py-1 rounded">
                      {mm.shortName || '-'}
                    </span>
                  )}
                </td>
                <td className="p-4 text-center">
                  {editingId === mm.id ? (
                    <UnitSelect
                      className="w-full"
                      unit={editForm.unit}
                      unitCode={editForm.unitCode}
                      onChange={(u) => setEditForm((prev) => ({ ...prev, ...u }))}
                    />
                  ) : (
                    <span className="font-semibold text-slate-700">{mm.unit || '-'}</span>
                  )}
                </td>
                <td className="p-4 text-center">
                  {editingId === mm.id ? (
                    <input
                      type="number"
                      className="w-full p-2 border border-blue-300 rounded outline-none text-center"
                      value={editForm.price}
                      onChange={(e) => setEditForm((prev) => ({ ...prev, price: e.target.value }))}
                    />
                  ) : (
                    <>
                      <span className="font-bold text-slate-700 tabular-nums dir-ltr inline-block">
                        {formatCurrency(mm.defaultPrice)}
                      </span>
                      {(mm.priceTiers?.length ?? 0) > 0 && (
                        <span className="block text-[11px] font-bold text-indigo-600">{mm.priceTiers!.length} درجات سعر</span>
                      )}
                    </>
                  )}
                </td>
                <td className="p-4 text-center">
                  {editingId === mm.id ? (
                    <div className="flex gap-2 justify-center">
                      <button
                        onClick={() => onSaveEdit(mm.id)}
                        className="bg-emerald-100 text-emerald-700 p-2 rounded hover:bg-emerald-200"
                        title="حفظ"
                      >
                        <Check className="w-4 h-4" />
                      </button>
                      <button
                        onClick={onCancelEdit}
                        className="bg-slate-100 text-slate-600 p-2 rounded hover:bg-slate-200"
                        title="إلغاء"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    </div>
                  ) : (
                    <div className="flex gap-2 justify-center">
                      {canEdit && (
                        <>
                          <button
                            onClick={() => setTaggingId(taggingId === mm.id ? null : mm.id)}
                            className={`p-2 rounded ${
                              taggingId === mm.id
                                ? 'bg-purple-600 text-white'
                                : 'text-purple-600 bg-purple-50 hover:bg-purple-100'
                            }`}
                            title="ربط بأقسام العمل وتصنيف المادة"
                          >
                            <Package className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => onEditTiers(mm)}
                            className="text-indigo-600 bg-indigo-50 p-2 rounded hover:bg-indigo-100"
                            title="أسعار البيع حسب الدرجة"
                          >
                            <Tags className="w-4 h-4" />
                          </button>
                          <button
                            onClick={() => onStartEdit(mm)}
                            className="text-blue-600 bg-blue-50 p-2 rounded hover:bg-blue-100"
                            title="تعديل المادة"
                          >
                            <Edit className="w-4 h-4" />
                          </button>
                        </>
                      )}
                      {canDelete && (
                        <button
                          onClick={() => onDelete(mm)}
                          className="text-red-500 bg-red-50 p-2 rounded hover:bg-red-100"
                          title="حذف المادة"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )}
                      {!canEdit && !canDelete && (
                        <span className="text-xs text-slate-400 font-medium">عرض فقط</span>
                      )}
                    </div>
                  )}
                </td>
              </tr>
              {taggingId === mm.id && (
                <tr className="bg-purple-50/50">
                  <td colSpan={6} className="p-4 border-b border-slate-200">
                    <div className="flex flex-col gap-3">
                      <span className="text-sm font-bold text-purple-800">
                        ربط المادة "{mm.name}" بأقسام العمل:
                      </span>
                      <div className="flex flex-wrap gap-2">
                        {worksOf.map((w) => {
                          const isSelected = mm.worksOfIds?.includes(w.id);
                          return (
                            <button
                              key={w.id}
                              onClick={() => onToggleTag(mm.id, w.id)}
                              className={`px-4 py-2 rounded-full text-xs font-bold border transition-all flex items-center gap-1.5 ${
                                isSelected
                                  ? 'bg-purple-600 text-white border-purple-600 shadow-md'
                                  : 'bg-white text-slate-600 border-slate-300 hover:border-purple-400'
                              }`}
                            >
                              {isSelected && <Check className="w-3.5 h-3.5" />} {w.name}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  </td>
                </tr>
              )}
            </React.Fragment>
          ))}
        </tbody>
      </table>
    </div>
  );
};
