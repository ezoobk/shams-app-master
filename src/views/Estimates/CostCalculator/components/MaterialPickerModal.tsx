import React from 'react';
import { Plus, Search, X } from 'lucide-react';
import type { EstimateMaterial, MasterMaterial, WorksOf } from '../../../../types';
import { formatCurrency } from '../../../../utils/formatters';
import type { MaterialModalState, NewMaterialFormState } from '../types';

export interface MaterialPickerModalProps {
  materialModal: MaterialModalState;
  worksOf: WorksOf[];
  materials: EstimateMaterial[];
  masterMaterials: MasterMaterial[];
  activeModalSuggestions: MasterMaterial[];
  modalSearch: string;
  showNewMaterialForm: boolean;
  newMatForm: NewMaterialFormState;
  onSearchChange: (val: string) => void;
  onShowNewForm: (show: boolean) => void;
  onChangeNewMatForm: (next: NewMaterialFormState) => void;
  onSelectMaterial: (masterMat: MasterMaterial) => void;
  onSubmitNewMaterial: () => void;
  onClose: () => void;
}

export const MaterialPickerModal: React.FC<MaterialPickerModalProps> = ({
  materialModal,
  worksOf,
  materials,
  masterMaterials,
  activeModalSuggestions,
  modalSearch,
  showNewMaterialForm,
  newMatForm,
  onSearchChange,
  onShowNewForm,
  onChangeNewMatForm,
  onSelectMaterial,
  onSubmitNewMaterial,
  onClose,
}) => {
  const sectionName = worksOf.find((w) => w.id === materialModal.worksOfId)?.name || 'القسم غير معروف';
  const itemName = materials.find((m) => m.id === materialModal.matId)?.itemName || 'بند مخصص';
  const hasExactMatch = masterMaterials.some(
    (mm) =>
      mm.name.toLowerCase() === modalSearch.trim().toLowerCase() ||
      (mm.shortName && mm.shortName.toLowerCase() === modalSearch.trim().toLowerCase())
  );

  return (
    <div className="fixed inset-0 bg-slate-900/60 z-[9999] flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-2xl overflow-hidden flex flex-col max-h-[85vh]">
        <div className="bg-slate-800 text-white p-4 flex justify-between items-start">
          <div>
            <h3 className="font-bold text-lg flex items-center gap-2 mb-1.5">
              <Search className="w-5 h-5 text-blue-400" /> اختيار أو إضافة مادة
            </h3>
            <div className="flex items-center flex-wrap gap-2 mt-1">
              <span className="text-white font-bold bg-slate-700 px-3 py-1 rounded-md text-sm shadow-sm">
                {sectionName}
              </span>
              <span className="text-white font-bold text-lg">{itemName}</span>
            </div>
          </div>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 bg-slate-700/50 rounded hover:bg-red-500"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {showNewMaterialForm ? (
          <div className="flex-1 overflow-y-auto p-6 bg-slate-50 flex flex-col gap-4">
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-1">
                اسم المادة (الكامل) <span className="text-red-500">*</span>
              </label>
              <input
                autoFocus
                type="text"
                className="w-full p-2 border border-slate-300 rounded outline-none focus:border-blue-500"
                value={newMatForm.name}
                onChange={(e) => onChangeNewMatForm({ ...newMatForm, name: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-sm font-bold text-slate-700 mb-1">الاسم المختصر (اختياري)</label>
              <input
                type="text"
                className="w-full p-2 border border-slate-300 rounded outline-none focus:border-blue-500"
                value={newMatForm.shortName}
                onChange={(e) => onChangeNewMatForm({ ...newMatForm, shortName: e.target.value })}
              />
            </div>
            <div className="flex gap-4">
              <div className="flex-1">
                <label className="block text-sm font-bold text-slate-700 mb-1">
                  السعر الافتراضي <span className="text-red-500">*</span>
                </label>
                <input
                  type="number"
                  className="w-full p-2 border border-slate-300 rounded outline-none focus:border-blue-500 dir-ltr tabular-nums"
                  value={newMatForm.defaultPrice}
                  onChange={(e) => onChangeNewMatForm({ ...newMatForm, defaultPrice: e.target.value })}
                />
              </div>
              <div className="flex-1">
                <label className="block text-sm font-bold text-slate-700 mb-1">الوحدة</label>
                <input
                  type="text"
                  className="w-full p-2 border border-slate-300 rounded outline-none focus:border-blue-500"
                  value={newMatForm.unit}
                  onChange={(e) => onChangeNewMatForm({ ...newMatForm, unit: e.target.value })}
                />
              </div>
            </div>
            <div className="flex gap-2 mt-4 pt-4 border-t border-slate-200">
              <button
                onClick={onSubmitNewMaterial}
                className="flex-1 bg-blue-600 text-white font-bold py-3 rounded-lg hover:bg-blue-700 shadow-md transition-colors"
              >
                حفظ واعتماد المادة
              </button>
              <button
                onClick={() => onShowNewForm(false)}
                className="flex-1 bg-slate-200 text-slate-700 font-bold py-3 rounded-lg hover:bg-slate-300 transition-colors"
              >
                إلغاء والعودة للبحث
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="p-4 bg-slate-50 border-b border-slate-200">
              <input
                autoFocus
                type="text"
                placeholder="ابحث عن مادة أو اكتب اسماً جديداً لإضافته..."
                className="w-full p-3 border-2 border-blue-400 rounded-lg outline-none text-lg shadow-sm"
                value={modalSearch}
                onChange={(e) => onSearchChange(e.target.value)}
              />
            </div>
            <div className="flex-1 overflow-y-auto p-4 bg-slate-100 flex flex-col gap-2">
              {activeModalSuggestions.map((mm) => (
                <button
                  key={mm.id}
                  onClick={() => onSelectMaterial(mm)}
                  className="w-full text-start bg-white p-4 rounded-lg border border-slate-200 shadow-sm hover:border-blue-400 hover:shadow-md transition-all flex justify-between items-center group"
                >
                  <div className="flex flex-col">
                    <span className="font-bold text-slate-800 text-lg">{mm.shortName || mm.name}</span>
                    {mm.shortName && mm.shortName !== mm.name && (
                      <span className="text-slate-500 text-sm">{mm.name}</span>
                    )}
                  </div>
                  <div className="flex items-center gap-4">
                    {mm.worksOfIds?.includes(materialModal.worksOfId) && (
                      <span className="text-xs bg-emerald-100 text-emerald-700 px-2 py-1 rounded-full font-bold">
                        مرتبط بالقسم
                      </span>
                    )}
                    <span className="bg-slate-100 text-slate-700 font-mono px-3 py-1 rounded font-bold dir-ltr border border-slate-200 tabular-nums">
                      {formatCurrency(mm.defaultPrice)}
                    </span>
                  </div>
                </button>
              ))}

              {modalSearch.trim() !== '' && !hasExactMatch && (
                <button
                  onClick={() => {
                    onChangeNewMatForm({
                      name: modalSearch.trim(),
                      shortName: modalSearch.trim(),
                      defaultPrice: '',
                      unit: 'قطعة',
                    });
                    onShowNewForm(true);
                  }}
                  className="w-full text-start bg-blue-50 p-4 rounded-lg border-2 border-dashed border-blue-400 shadow-sm hover:bg-blue-100 transition-all flex justify-between items-center"
                >
                  <div className="flex items-center gap-3">
                    <div className="bg-blue-600 text-white p-2 rounded-lg">
                      <Plus className="w-5 h-5" />
                    </div>
                    <div>
                      <div className="font-bold text-blue-800 text-lg">إضافة كصنف جديد واعتماده</div>
                      <div className="text-blue-600 font-semibold">{modalSearch.trim()}</div>
                    </div>
                  </div>
                </button>
              )}

              {activeModalSuggestions.length === 0 && modalSearch.trim() === '' && (
                <div className="text-center p-8 text-slate-400 font-medium">اكتب للبحث عن المواد...</div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
};
