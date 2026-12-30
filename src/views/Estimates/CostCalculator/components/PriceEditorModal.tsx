import React from 'react';
import { Check, Save } from 'lucide-react';
import { Button } from '../../../../components/ui/Button';
import { Field, Input } from '../../../../components/ui/Field';
import { Modal } from '../../../../components/ui/Modal';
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
    <Modal
      isOpen
      onClose={onClose}
      size="md"
      title="تعديل السعر"
      footer={
        <Button variant="secondary" onClick={onClose}>
          إلغاء
        </Button>
      }
    >
      <div className="flex flex-col gap-4">
        <dl className="rounded-control bg-surface-muted p-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-sm">
          <dt className="text-ink-muted">القسم</dt>
          <dd className="font-semibold text-ink">{w?.name || 'القسم غير معروف'}</dd>
          <dt className="text-ink-muted">البند</dt>
          <dd className="font-semibold text-ink">{mat.itemName || 'بند مخصص'}</dd>
          <dt className="text-ink-muted">المادة</dt>
          <dd className="font-semibold text-brand-ink">{mat.name || mat.fullName || 'مادة مخصصة'}</dd>
        </dl>

        <dl className="grid grid-cols-3 gap-2 text-center">
          <div className="rounded-control border border-border-subtle p-2">
            <dt className="text-xs text-ink-muted">الكمية</dt>
            <dd className="font-semibold text-ink tabular-nums">{mat.qty}</dd>
          </div>
          <div className="rounded-control border border-border-subtle p-2">
            <dt className="text-xs text-ink-muted">الوحدة</dt>
            <dd className="font-semibold text-ink">{mat.unit || '-'}</dd>
          </div>
          <div className="rounded-control border border-border-subtle p-2">
            <dt className="text-xs text-ink-muted">الإجمالي (الجديد)</dt>
            <dd className="font-semibold text-success-ink tabular-nums whitespace-nowrap">
              {formatCurrency(currentTotal)}
            </dd>
          </div>
        </dl>

        <Field label="سعر الوحدة الجديد">
          {({ id }) => (
            <Input
              id={id}
              data-autofocus
              type="number"
              min="0"
              dir="ltr"
              className="min-h-14 text-xl text-center font-bold tabular-nums"
              value={priceModal.price}
              onChange={(e) => onChangePrice({ ...priceModal, price: e.target.value })}
              onFocus={(e) => e.target.select()}
            />
          )}
        </Field>

        <div className="flex flex-col gap-2">
          <Button size="lg" fullWidth icon={Check} onClick={() => onSaveLocal(mat.id, priceModal.price)}>
            الاستخدام هنا فقط
          </Button>
          {masterMat?.cardPrice !== undefined && !isComposite ? (
            <p className="text-xs text-ink-muted bg-surface-muted rounded-control p-3 leading-relaxed">
              تكلفة «{masterMat.name}» هي متوسط ما دُفع في الكمية الموجودة في المخزون (<span dir="ltr">{formatCurrency(masterMat.defaultPrice)}</span>)، وتتغير مع
              كل شراء. سعرها في بطاقة المادة <span dir="ltr">{formatCurrency(masterMat.cardPrice)}</span>.
            </p>
          ) : isComposite ? (
            <p className="text-xs text-warning-ink bg-warning-soft rounded-control p-3 leading-relaxed">
              «{masterMat?.name}» مادة مركبة: سعرها المرجعي يُحسب من مكوناتها. لتغييره عدّل أسعار المكونات أو تركيبها من
              صفحة المواد.
            </p>
          ) : (
            <Button
              size="lg"
              fullWidth
              variant="secondary"
              icon={Save}
              onClick={() => onSaveMaster(mat.id, priceModal.price)}
            >
              {masterMat ? 'تعديل السعر المرجعي واعتماده هنا' : 'إضافة كصنف مرجعي جديد واعتماده هنا'}
            </Button>
          )}
        </div>
      </div>
    </Modal>
  );
};
