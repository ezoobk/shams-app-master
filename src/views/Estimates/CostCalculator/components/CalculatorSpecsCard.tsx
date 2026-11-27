import React from 'react';
import type { EstimateCategory, EstimateSpecsDraft } from '../../../../types';

export interface CalculatorSpecsCardProps {
  specs: EstimateSpecsDraft;
  estimateCategories: EstimateCategory[];
  onChangeSpecs: (next: EstimateSpecsDraft) => void;
}

export const CalculatorSpecsCard: React.FC<CalculatorSpecsCardProps> = ({
  specs,
  estimateCategories,
  onChangeSpecs,
}) => {
  return (
    <div className="mb-8 bg-slate-50 p-4 rounded-lg border border-slate-100">
      <h3 className="font-semibold text-slate-700 mb-4 border-b border-slate-200 pb-2">
        1. المواصفات الفنية الأساسية (إلزامية)
      </h3>
      <div className="grid grid-cols-1 md:grid-cols-5 gap-4">
        <div className="md:col-span-2">
          <label className="block text-sm font-medium text-slate-700 mb-1">وصف المنتج *</label>
          <input
            type="text"
            className="w-full p-2 border border-slate-300 rounded outline-none focus:border-blue-500"
            value={specs.desc}
            onChange={(e) => onChangeSpecs({ ...specs, desc: e.target.value })}
            placeholder="مثال: مقطورة 3 محور"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">الشاصية *</label>
          <input
            type="text"
            className="w-full p-2 border border-slate-300 rounded outline-none focus:border-blue-500"
            value={specs.chassis}
            onChange={(e) => onChangeSpecs({ ...specs, chassis: e.target.value })}
            placeholder="نوع الشاصية"
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">الطول (م) *</label>
          <input
            type="number"
            className="w-full p-2 border border-slate-300 rounded text-center outline-none focus:border-blue-500 tabular-nums"
            value={specs.length}
            onChange={(e) => onChangeSpecs({ ...specs, length: e.target.value })}
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">العرض (م) *</label>
          <input
            type="number"
            className="w-full p-2 border border-slate-300 rounded text-center outline-none focus:border-blue-500 tabular-nums"
            value={specs.width}
            onChange={(e) => onChangeSpecs({ ...specs, width: e.target.value })}
          />
        </div>
        <div>
          <label className="block text-sm font-medium text-slate-700 mb-1">الارتفاع (م) *</label>
          <input
            type="number"
            className="w-full p-2 border border-slate-300 rounded text-center outline-none focus:border-blue-500 tabular-nums"
            value={specs.height}
            onChange={(e) => onChangeSpecs({ ...specs, height: e.target.value })}
          />
        </div>
        <div className="md:col-span-2">
          <label className="block text-sm font-medium text-slate-700 mb-1">التصنيف</label>
          <select
            className="w-full p-2 border border-slate-300 rounded outline-none focus:border-blue-500 bg-white"
            value={specs.categoryId || ''}
            onChange={(e) => onChangeSpecs({ ...specs, categoryId: e.target.value })}
          >
            <option value="">بدون تصنيف</option>
            {estimateCategories.map((cat) => (
              <option key={cat.id} value={cat.id}>
                {cat.name}
              </option>
            ))}
          </select>
        </div>
        <div className="md:col-span-3">
          <label className="block text-sm font-medium text-slate-700 mb-1">ملاحظات (اختياري)</label>
          <input
            type="text"
            className="w-full p-2 border border-slate-300 rounded outline-none focus:border-blue-500"
            value={specs.notes}
            onChange={(e) => onChangeSpecs({ ...specs, notes: e.target.value })}
            placeholder="هذه الملاحظة تظهر في أوامر التصنيع ولن تظهر في الفواتير..."
          />
        </div>
      </div>
    </div>
  );
};
