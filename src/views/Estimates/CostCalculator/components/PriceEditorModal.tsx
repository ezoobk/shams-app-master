import React from 'react';
import { Check, Save, X } from 'lucide-react';
import type { EstimateMaterial, MasterMaterial, WorksOf } from '../../../../types';
import { formatCurrency } from '../../../../utils/formatters';
import type { PriceModalState } from '../types';
import { findMasterMaterialMatch } from '../utils/costCalculatorMath';
import { isCompositeKind } from '../../../../config/compositeMaterials';

export interface PriceEditorModalProps {
  priceModal: PriceModalState;
  materials: EstimateMaterial[];
  worksOf: WorksOf[];
  masterMaterials: MasterMaterial[];
  onChangePrice: (next: PriceModalState) => void;
  onSaveLocal: (matId: number | string, price: number | string) => void;
  onSaveMaster: (matId: number | string, price: number | string) => void;
  onClose: () => void;
}

export const PriceEditorModal: React.FC<PriceEditorModalProps> = ({
  priceModal,
  materials,
  worksOf,
  masterMaterials,
  onChangePrice,
  onSaveLocal,
  onSaveMaster,
  onClose,
}) => {
  const mat = materials.find((m) => m.id === priceModal.matId);
  if (!mat) return null;
  const w = worksOf.find((sec) => sec.id === mat.worksOf);
  const masterMat = findMasterMaterialMatch(mat, masterMaterials);
  // A composite's reference price is rolled up from its components, so it can't be overwritten here.
  const isComposite = !!masterMat && isCompositeKind(masterMat.kind);
  const currentTotal = Number(mat.qty || 0) * Number(priceModal.price || 0);

  return (
    <div className="fixed inset-0 bg-slate-900/60 z-[9999] flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col">
        <div className="bg-slate-800 text-white p-4 flex justify-between items-center">
          <h3 className="font-bold text-lg flex items-center gap-2">تعديل السعر</h3>
          <button
            onClick={onClose}
            className="text-slate-400 hover:text-white p-1 bg-slate-700/50 rounded hover:bg-red-500"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 bg-slate-50 flex flex-col gap-6">
          <div className="bg-white border border-slate-200 rounded-lg p-4 shadow-sm flex flex-col gap-3">
            <div className="flex items-center gap-2">
              <span className="bg-slate-100 text-slate-600 px-2 py-1 rounded text-xs font-bold border border-slate-200">
                القسم
              </span>
              <span className="font-bold text-slate-800 text-sm">{w?.name || 'القسم غير معروف'}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="bg-slate-100 text-slate-600 px-2 py-1 rounded text-xs font-bold border border-slate-200">
                البند
              </span>
              <span className="font-bold text-slate-800 text-sm">{mat.itemName || 'بند مخصص'}</span>
            </div>
            <div className="flex items-center gap-2">
              <span className="bg-slate-100 text-slate-600 px-2 py-1 rounded text-xs font-bold border border-slate-200">
                المادة
              </span>
              <span className="font-bold text-blue-700 text-sm">
                {mat.name || mat.fullName || 'مادة مخصصة'}
              </span>
            </div>

            <div className="flex items-center gap-6 mt-2 pt-3 border-t border-slate-100">
              <div>
                <span className="text-slate-500 text-xs block mb-1">الكمية</span>
                <span className="font-bold font-mono bg-slate-100 px-3 py-1 rounded border border-slate-200 tabular-nums">
                  {mat.qty}
                </span>
              </div>
              <div>
                <span className="text-slate-500 text-xs block mb-1">الوحدة</span>
                <span className="font-bold bg-slate-100 px-3 py-1 rounded border border-slate-200">
                  {mat.unit || '-'}
                </span>
              </div>
              <div>
                <span className="text-slate-500 text-xs block mb-1">الإجمالي (الجديد)</span>
                <span className="font-bold text-emerald-600 font-mono bg-emerald-50 px-3 py-1 rounded border border-emerald-200 tabular-nums">
                  {formatCurrency(currentTotal)}
                </span>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-sm font-bold text-slate-700 mb-2">سعر الوحدة الجديد</label>
            <input
              autoFocus
              type="number"
              min="0"
              className="w-full p-4 border-2 border-blue-400 rounded-lg text-xl text-center outline-none focus:ring-4 focus:ring-blue-100 dir-ltr font-mono font-bold tabular-nums"
              value={priceModal.price}
              onChange={(e) => onChangePrice({ ...priceModal, price: e.target.value })}
              onFocus={(e) => e.target.select()}
            />
          </div>

          <div className="flex flex-col gap-2">
            <button
              onClick={() => onSaveLocal(mat.id, priceModal.price)}
              className="w-full bg-blue-600 hover:bg-blue-700 text-white font-bold py-3.5 rounded-lg shadow transition-colors flex items-center justify-center gap-2"
            >
              <Check className="w-5 h-5" /> الاستخدام هنا فقط
            </button>
            {isComposite ? (
              <p className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3 leading-relaxed">
                «{masterMat?.name}» مادة مركبة: سعرها المرجعي يُحسب من مكوناتها. لتغييره عدّل أسعار المكونات أو تركيبها من صفحة
                المواد.
              </p>
            ) : (
            <button
              onClick={() => onSaveMaster(mat.id, priceModal.price)}
              className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-3.5 rounded-lg shadow transition-colors flex items-center justify-center gap-2"
            >
              <Save className="w-5 h-5" />{' '}
              {masterMat ? 'تعديل السعر المرجعي واعتماده هنا' : 'إضافة كصنف مرجعي جديد واعتماده هنا'}
            </button>
            )}
            <button
              onClick={onClose}
              className="w-full bg-slate-200 hover:bg-slate-300 text-slate-700 font-bold py-3.5 rounded-lg transition-colors mt-2"
            >
              إلغاء
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
