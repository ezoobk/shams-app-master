import React from 'react';
import type { EstimateCategory, EstimateSpecsDraft } from '../../../../types';
import { useProductFields } from '../../../../hooks/useProductFields';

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
  const { fields, profile } = useProductFields();
  const enabledFields = fields.filter((f) => f.enabled);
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
            placeholder={profile.productExample}
          />
        </div>
        {enabledFields.map((f) => (
          <div key={f.key}>
            <label className="block text-sm font-medium text-slate-700 mb-1">
              {f.label}
              {f.required ? ' *' : ''}
            </label>
            <input
              type={f.type === 'number' ? 'number' : 'text'}
              className={`w-full p-2 border border-slate-300 rounded outline-none focus:border-blue-500 ${
                f.type === 'number' ? 'text-center tabular-nums' : ''
              }`}
              value={specs[f.key] ?? ''}
              onChange={(e) => onChangeSpecs({ ...specs, [f.key]: e.target.value })}
              placeholder={f.placeholder}
            />
          </div>
        ))}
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
