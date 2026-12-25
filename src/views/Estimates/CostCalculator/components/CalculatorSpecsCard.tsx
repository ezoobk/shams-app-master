import React from 'react';
import type { EstimateCategory, EstimateSpecsDraft } from '../../../../types';
import { useProductFields } from '../../../../hooks/useProductFields';
import { ClipboardList } from 'lucide-react';
import { Card, CardHeader } from '../../../../components/ui/Card';
import { Field, Input, MultilineInput, Select } from '../../../../components/ui/Field';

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
    <Card data-guide="calc-specs">
      <CardHeader title="1. المواصفات الفنية الأساسية" description="الحقول المعلّمة بـ * إلزامية" icon={ClipboardList} />
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-4">
        <Field label="وصف المنتج" required className="sm:col-span-2">
          {({ id }) => (
            <MultilineInput
              id={id}
              value={specs.desc}
              onChange={(e) => onChangeSpecs({ ...specs, desc: e.target.value })}
              placeholder={profile.productExample}
            />
          )}
        </Field>
        {enabledFields.map((f) => (
          <Field key={f.key} label={f.label} required={f.required}>
            {({ id }) => (
              <Input
                id={id}
                type={f.type === 'number' ? 'number' : 'text'}
                dir={f.type === 'number' ? 'ltr' : undefined}
                className={f.type === 'number' ? 'text-center tabular-nums' : ''}
                value={specs[f.key] ?? ''}
                onChange={(e) => onChangeSpecs({ ...specs, [f.key]: e.target.value })}
                placeholder={f.placeholder}
              />
            )}
          </Field>
        ))}
        <Field label="التصنيف" className="sm:col-span-2">
          {({ id }) => (
            <Select
              id={id}
              value={specs.categoryId || ''}
              onChange={(e) => onChangeSpecs({ ...specs, categoryId: e.target.value })}
            >
              <option value="">بدون تصنيف</option>
              {estimateCategories.map((cat) => (
                <option key={cat.id} value={cat.id}>
                  {cat.name}
                </option>
              ))}
            </Select>
          )}
        </Field>
        <Field label="ملاحظات (اختياري)" className="sm:col-span-2 md:col-span-3">
          {({ id }) => (
            <MultilineInput
              id={id}
              value={specs.notes}
              onChange={(e) => onChangeSpecs({ ...specs, notes: e.target.value })}
              placeholder="هذه الملاحظة تظهر في أوامر التصنيع ولن تظهر في الفواتير..."
            />
          )}
        </Field>
      </div>
    </Card>
  );
};
