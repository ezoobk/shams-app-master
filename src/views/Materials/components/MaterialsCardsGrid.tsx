import React from 'react';
import { Check, Edit, Package, Tags, Trash2, X } from 'lucide-react';
import type { MasterMaterial, WorksOf } from '../../../types';
import { formatCurrency } from '../../../utils/formatters';
import { UnitSelect } from '../../../components/ui/UnitSelect';
import { CompositeBadge } from './CompositeBadge';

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
}) => {
  return (
    <div className="p-3 sm:p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 2xl:grid-cols-4 gap-4 bg-white border-t border-slate-200">
      {materials.map((mm, idx) => (
        <div
          key={mm.id}
          className="bg-white p-4 rounded-xl shadow-sm border border-slate-200 transition-shadow hover:shadow-md flex flex-col relative"
        >
          {editingId === mm.id ? (
            <div className="flex flex-col gap-2">
              <input
                type="text"
                className="w-full p-2 border border-blue-300 rounded outline-none text-sm font-bold text-start"
                value={editForm.name}
                onChange={(e) => setEditForm((prev) => ({ ...prev, name: e.target.value }))}
                placeholder="الاسم الكامل"
              />
              <div className="flex gap-2">
                <input
                  type="text"
                  className="w-1/2 p-2 border border-blue-300 rounded outline-none text-sm text-start"
                  placeholder="الاسم المختصر"
                  value={editForm.shortName || ''}
                  onChange={(e) => setEditForm((prev) => ({ ...prev, shortName: e.target.value }))}
                />
                <UnitSelect
                  className="w-1/2"
                  unit={editForm.unit}
                  unitCode={editForm.unitCode}
                  onChange={(u) => setEditForm((prev) => ({ ...prev, ...u }))}
                />
              </div>
              <input
                type="number"
                className="w-full p-2 border border-blue-300 rounded outline-none text-sm dir-ltr"
                value={editForm.price}
                onChange={(e) => setEditForm((prev) => ({ ...prev, price: e.target.value }))}
                placeholder="السعر"
              />
              <div className="flex gap-2 justify-end mt-2">
                <button
                  onClick={() => onSaveEdit(mm.id)}
                  className="bg-emerald-100 text-emerald-700 min-h-[38px] p-2 rounded-lg hover:bg-emerald-200 flex-1 flex justify-center items-center gap-1 font-bold text-sm"
                >
                  <Check className="w-4 h-4" /> حفظ
                </button>
                <button
                  onClick={onCancelEdit}
                  className="bg-slate-100 text-slate-600 min-h-[38px] min-w-[38px] rounded-lg hover:bg-slate-200 flex items-center justify-center font-bold px-3"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap justify-between items-start gap-2 mb-3 border-b border-slate-100 pb-3">
                <div className="flex items-start gap-2 min-w-0 flex-1">
                  <span className="text-slate-400 font-mono tabular-nums text-xs shrink-0 mt-1">
                    #{idx + 1}
                  </span>
                  <h3 className="font-bold text-slate-800 text-base sm:text-lg leading-tight break-words min-w-0">
                    {mm.name}
                  </h3>
                  <CompositeBadge material={mm} />
                </div>
                <span className="font-bold text-slate-600 bg-slate-100 px-2 py-1 rounded text-xs shrink-0">
                  {mm.shortName || '-'}
                </span>
              </div>
              <div className="flex-1 space-y-2 mb-4">
                <div className="flex justify-between items-center text-sm">
                  <span className="text-slate-500 font-bold">الوحدة:</span>
                  <span className="font-semibold text-slate-700">{mm.unit || '-'}</span>
                </div>
                <div className="flex justify-between items-center bg-slate-50 p-2 rounded">
                  <span className="text-slate-500 font-bold text-xs uppercase">السعر الافتراضي:</span>
                  <span className="font-black text-slate-800 tabular-nums dir-ltr">
                    {formatCurrency(mm.defaultPrice)}
                  </span>
                </div>
                {(mm.priceTiers?.length ?? 0) > 0 && (
                  <span className="block text-[11px] font-bold text-indigo-600">{mm.priceTiers!.length} درجات سعر</span>
                )}
              </div>
              <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-slate-100 mt-auto">
                {canEdit && (
                  <>
                    <button
                      onClick={() => setTaggingId(taggingId === mm.id ? null : mm.id)}
                      className={`min-h-[38px] px-3 py-2 rounded-lg flex-1 flex justify-center items-center gap-1 font-bold text-xs ${
                        taggingId === mm.id
                          ? 'bg-purple-600 text-white'
                          : 'text-purple-600 bg-purple-50 hover:bg-purple-100'
                      }`}
                      title="ربط بأقسام العمل"
                    >
                      <Package className="w-4 h-4" /> ربط
                    </button>
                    <button
                      onClick={() => onEditTiers(mm)}
                      className="text-indigo-600 bg-indigo-50 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg hover:bg-indigo-100"
                      title="أسعار البيع حسب الدرجة"
                    >
                      <Tags className="w-4 h-4" />
                    </button>
                    <button
                      onClick={() => onStartEdit(mm)}
                      className="text-blue-600 bg-blue-50 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg hover:bg-blue-100"
                      title="تعديل المادة"
                    >
                      <Edit className="w-4 h-4" />
                    </button>
                  </>
                )}
                {canDelete && (
                  <button
                    onClick={() => onDelete(mm)}
                    className="text-red-500 bg-red-50 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-lg hover:bg-red-100"
                    title="حذف المادة"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                )}
                {!canEdit && !canDelete && (
                  <span className="text-xs text-slate-400 font-medium py-1">عرض فقط</span>
                )}
              </div>
            </>
          )}
          {taggingId === mm.id && (
            <div className="mt-3 pt-3 border-t border-purple-100 bg-purple-50/50 p-3 rounded-lg -mx-1 -mb-1 animate-in fade-in slide-in-from-top-2">
              <span className="text-xs font-bold text-purple-800 block mb-2">ربط بـ:</span>
              <div className="flex flex-wrap gap-1.5">
                {worksOf.map((w) => {
                  const isSelected = mm.worksOfIds?.includes(w.id);
                  return (
                    <button
                      key={w.id}
                      onClick={() => onToggleTag(mm.id, w.id)}
                      className={`px-3 py-1.5 min-h-[34px] rounded-full text-[11px] font-bold border transition-all flex items-center gap-1 ${
                        isSelected
                          ? 'bg-purple-600 text-white border-purple-600 shadow-sm'
                          : 'bg-white text-slate-600 border-slate-300 hover:border-purple-400'
                      }`}
                    >
                      {isSelected && <Check className="w-3 h-3" />} {w.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      ))}
    </div>
  );
};
