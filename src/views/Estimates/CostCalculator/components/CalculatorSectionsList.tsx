import React from 'react';
import { ArrowDown, ArrowUp, ChevronDown, ChevronUp, Eye, EyeOff, Plus, Trash2 } from 'lucide-react';
import type { EstimateMaterial, MasterItem } from '../../../../types';
import { formatCurrency } from '../../../../utils/formatters';
import type { SectionViewItem } from '../types';
import { computeSectionSubtotal, normalizeCalculatorText } from '../utils/costCalculatorMath';

export interface CalculatorSectionsListProps {
  sections: SectionViewItem[];
  materials: EstimateMaterial[];
  masterItems: MasterItem[];
  expandedSections: Record<string, boolean>;
  inputRefs: React.MutableRefObject<Record<string | number, HTMLElement | null>>;
  onToggleSection: (id: string) => void;
  onAddMaterial: (worksOfId?: string) => void;
  onToggleVisibility: (id: number | string) => void;
  onUpdateMaterial: (
    id: number | string,
    field: keyof EstimateMaterial,
    value: string | number | boolean
  ) => void;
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
  return (
    <div className="w-full lg:w-3/4 space-y-6">
      {sections.map((w) => {
        const sectionMats = materials.filter((m) => m.worksOf === w.id);
        const sectionTotal = computeSectionSubtotal(materials, w.id);

        return (
          <div
            key={w.id}
            id={`section-${w.id}`}
            className="relative bg-white border border-slate-200 rounded-lg shadow-sm overflow-hidden scroll-m-20"
          >
            <div className="flex justify-between items-center bg-slate-50 p-3 border-b border-slate-200">
              <button
                onClick={() => onToggleSection(w.id)}
                className="flex items-center gap-3 hover:text-blue-600 transition-colors"
              >
                <div className="p-1 bg-white border border-slate-200 rounded shadow-sm text-slate-500 hover:bg-blue-50 hover:text-blue-600">
                  {expandedSections[w.id] ? (
                    <ChevronUp className="w-5 h-5" />
                  ) : (
                    <ChevronDown className="w-5 h-5" />
                  )}
                </div>
                <h3 className="font-bold text-slate-800 text-lg flex items-center gap-2">
                  {w.name}
                  {w.isDeleted && (
                    <span className="text-xs text-red-500 bg-red-50 px-2 py-0.5 rounded ms-2">(محذوف)</span>
                  )}
                  <span
                    className="text-sm font-semibold px-3 py-1 bg-slate-200/70 text-slate-700 rounded-full me-2 tabular-nums"
                    dir="ltr"
                  >
                    {formatCurrency(sectionTotal)}
                  </span>
                </h3>
              </button>
              <div className="flex gap-2">
                <button
                  onClick={() => onAddMaterial(w.id)}
                  className="text-sm bg-blue-100 text-blue-700 px-3 py-1.5 rounded-md hover:bg-blue-200 flex items-center gap-1 font-medium"
                >
                  <Plus className="w-4 h-4" /> إضافة مادة (سطر)
                </button>
              </div>
            </div>

            {expandedSections[w.id] && (
              <div className="overflow-x-auto">
                <table className="w-full text-start text-sm">
                  <thead className="bg-white text-slate-600 border-b border-slate-200">
                    <tr>
                      <th className="p-3 w-8 text-center border-s border-slate-200">#</th>
                      <th className="p-3 w-12 text-center" title="إظهار/إخفاء في المواصفات">
                        <Eye className="w-4 h-4 mx-auto" />
                      </th>
                      <th className="p-3 w-64 text-start border-s border-slate-200">البند (وصف العمل)</th>
                      <th className="p-3 text-start border-s border-slate-200">البيان / اسم المادة</th>
                      <th className="p-3 w-20 text-center border-s border-slate-200">الوحدة</th>
                      <th className="p-3 w-20 text-center border-s border-slate-200">الكمية</th>
                      <th className="p-3 w-28 text-center border-s border-slate-200">سعر الوحدة</th>
                      <th className="p-3 w-28 text-center border-s border-slate-200">الإجمالي</th>
                      <th className="p-3 w-12 text-center"></th>
                    </tr>
                  </thead>
                  <tbody>
                    {sectionMats.map((mat, idx) => {
                      const isLockedMasterItem =
                        masterItems.some(
                          (i) =>
                            i.worksOfId === mat.worksOf &&
                            normalizeCalculatorText(i.name) === normalizeCalculatorText(mat.itemName || '')
                        ) && (mat.itemName || '').trim() !== '';

                      return (
                        <tr
                          key={mat.id}
                          className={`border-b border-slate-100 transition-colors duration-200 hover:bg-blue-50/30 ${
                            mat.isVisible === false
                              ? 'opacity-40 grayscale bg-slate-100'
                              : !mat.name
                                ? 'opacity-60 bg-slate-50/50'
                                : 'bg-white'
                          }`}
                        >
                          <td className="p-2 border-s border-slate-100 text-center text-slate-400 font-mono text-xs tabular-nums">
                            {idx + 1}
                          </td>
                          <td className="p-2 text-center">
                            <button
                              onClick={() => onToggleVisibility(mat.id)}
                              className={`p-1 rounded border shadow-sm ${
                                mat.isVisible === false
                                  ? 'text-slate-300 bg-white border-slate-200'
                                  : 'text-blue-500 hover:bg-blue-50 border-slate-200'
                              }`}
                              title={mat.isVisible === false ? 'إظهار في الطباعة' : 'إخفاء من الطباعة'}
                            >
                              {mat.isVisible === false ? (
                                <EyeOff className="w-4 h-4" />
                              ) : (
                                <Eye className="w-4 h-4" />
                              )}
                            </button>
                          </td>
                          <td className="p-2 border-s border-slate-100 font-semibold text-slate-700">
                            <textarea
                              ref={(el) => {
                                inputRefs.current[mat.id] = el;
                              }}
                              placeholder="اكتب وصف المادة..."
                              className={`w-full p-2 border-b border-transparent outline-none resize-none overflow-hidden leading-tight ${
                                isLockedMasterItem
                                  ? 'bg-transparent text-slate-800 cursor-default'
                                  : 'focus:border-slate-300 focus:bg-white bg-transparent border-slate-200 hover:border-slate-300'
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
                          <td
                            className="p-2 border-s border-slate-100 group"
                            onClick={() => onOpenMaterialModal(mat.id, w.id)}
                          >
                            <div
                              className={`w-full p-2 border rounded whitespace-pre-wrap leading-tight overflow-hidden text-start min-h-[40px] cursor-pointer hover:border-blue-400 transition-colors ${
                                !mat.name
                                  ? 'text-slate-400 bg-slate-50 border-dashed border-slate-300'
                                  : 'bg-white border-slate-300 text-slate-800 font-semibold shadow-sm'
                              }`}
                            >
                              {mat.name || mat.fullName || 'اضغط لاختيار المادة...'}
                            </div>
                          </td>
                          <td className="p-2 border-s border-slate-100">
                            <input
                              type="text"
                              disabled={!mat.name}
                              className={`w-full p-2 border border-slate-300 rounded text-center outline-none ${
                                !mat.name ? 'bg-slate-100 cursor-not-allowed opacity-50' : 'focus:border-blue-500'
                              }`}
                              value={mat.unit || ''}
                              onChange={(e) => onUpdateMaterial(mat.id, 'unit', e.target.value)}
                            />
                          </td>
                          <td className="p-2 border-s border-slate-100">
                            <input
                              id={`mat-qty-${mat.id}`}
                              type="number"
                              min="1"
                              disabled={!mat.name}
                              className={`w-full p-2 border border-slate-300 rounded text-center outline-none tabular-nums ${
                                !mat.name ? 'bg-slate-100 cursor-not-allowed opacity-50' : 'focus:border-blue-500'
                              }`}
                              value={mat.qty}
                              onChange={(e) => onUpdateMaterial(mat.id, 'qty', e.target.value)}
                            />
                          </td>
                          <td
                            className="p-2 border-s border-slate-100"
                            onClick={() => {
                              if (mat.name) onOpenPriceModal(mat.id, mat.price);
                            }}
                          >
                            <div
                              className={`w-full p-2 border rounded text-center min-h-[40px] flex items-center justify-center transition-colors font-mono font-semibold tabular-nums ${
                                !mat.name
                                  ? 'bg-slate-100 border-slate-200 text-slate-400 cursor-not-allowed opacity-50'
                                  : 'cursor-pointer hover:border-blue-500 bg-white border-slate-300 text-slate-800 shadow-sm'
                              }`}
                            >
                              {mat.price}
                            </div>
                          </td>
                          <td className="p-2 text-center font-semibold text-slate-700 border-s border-slate-100 dir-ltr bg-slate-50/50 tabular-nums">
                            {formatCurrency(Number(mat.qty || 0) * Number(mat.price || 0))}
                          </td>
                          <td className="p-1 border-s border-slate-100">
                            <div className="flex gap-1 justify-center items-center h-full">
                              <div className="flex flex-col gap-1">
                                <button
                                  onClick={() => onMoveMaterial(mat.id, 'up')}
                                  className="text-slate-400 hover:text-blue-500 disabled:opacity-30 p-0.5 rounded hover:bg-blue-50 bg-white shadow-sm border"
                                >
                                  <ArrowUp className="w-3 h-3" />
                                </button>
                                <button
                                  onClick={() => onMoveMaterial(mat.id, 'down')}
                                  className="text-slate-400 hover:text-blue-500 disabled:opacity-30 p-0.5 rounded hover:bg-blue-50 bg-white shadow-sm border"
                                >
                                  <ArrowDown className="w-3 h-3" />
                                </button>
                              </div>
                              <button
                                onClick={() => onRemoveMaterial(mat.id)}
                                className="text-slate-400 hover:text-red-500 p-2 bg-white border rounded shadow-sm hover:bg-red-50 me-1"
                                disabled={materials.length === 1}
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })}
                    {sectionMats.length === 0 && (
                      <tr>
                        <td colSpan={9} className="p-4 text-center text-slate-400">
                          لم يتم إضافة بنود في هذا القسم بعد.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
};
