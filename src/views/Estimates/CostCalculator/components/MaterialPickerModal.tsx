import React from 'react';
import { Plus, Save, Search } from 'lucide-react';
import { Badge } from '../../../../components/ui/Badge';
import { Button } from '../../../../components/ui/Button';
import { Field, Input } from '../../../../components/ui/Field';
import { Modal } from '../../../../components/ui/Modal';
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
      (mm.shortName && mm.shortName.toLowerCase() === modalSearch.trim().toLowerCase()),
  );

  return (
    <Modal
      isOpen
      onClose={onClose}
      size="lg"
      title={
        <span className="flex items-center gap-2">
          <Search className="w-5 h-5 text-brand-primary" aria-hidden="true" /> اختيار أو إضافة مادة
        </span>
      }
      description={
        <span className="flex flex-wrap items-center gap-2 mt-1">
          <Badge tone="neutral">{sectionName}</Badge>
          <span className="font-semibold text-ink">{itemName}</span>
        </span>
      }
      footer={
        showNewMaterialForm ? (
          <>
            <Button variant="secondary" onClick={() => onShowNewForm(false)}>
              إلغاء والعودة للبحث
            </Button>
            <Button icon={Save} onClick={onSubmitNewMaterial}>
              حفظ واعتماد المادة
            </Button>
          </>
        ) : undefined
      }
    >
      {showNewMaterialForm ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <Field label="اسم المادة (الكامل)" required className="sm:col-span-2">
            {({ id }) => (
              <Input
                id={id}
                data-autofocus
                type="text"
                value={newMatForm.name}
                onChange={(e) => onChangeNewMatForm({ ...newMatForm, name: e.target.value })}
              />
            )}
          </Field>
          <Field label="الاسم المختصر (اختياري)" className="sm:col-span-2">
            {({ id }) => (
              <Input
                id={id}
                type="text"
                value={newMatForm.shortName}
                onChange={(e) => onChangeNewMatForm({ ...newMatForm, shortName: e.target.value })}
              />
            )}
          </Field>
          <Field label="السعر الافتراضي" required>
            {({ id }) => (
              <Input
                id={id}
                type="number"
                dir="ltr"
                className="tabular-nums"
                value={newMatForm.defaultPrice}
                onChange={(e) => onChangeNewMatForm({ ...newMatForm, defaultPrice: e.target.value })}
              />
            )}
          </Field>
          <Field label="الوحدة">
            {({ id }) => (
              <Input
                id={id}
                type="text"
                value={newMatForm.unit}
                onChange={(e) => onChangeNewMatForm({ ...newMatForm, unit: e.target.value })}
              />
            )}
          </Field>
        </div>
      ) : (
        <div className="space-y-3">
          <div className="relative">
            <Search
              className="w-4 h-4 text-ink-muted absolute start-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <Input
              data-autofocus
              type="search"
              aria-label="بحث عن مادة"
              placeholder="ابحث عن مادة أو اكتب اسماً جديداً لإضافته..."
              className="ps-9 min-h-11"
              value={modalSearch}
              onChange={(e) => onSearchChange(e.target.value)}
            />
          </div>
          <ul className="flex flex-col gap-2">
            {activeModalSuggestions.map((mm) => (
              <li key={mm.id}>
                <button
                  type="button"
                  onClick={() => onSelectMaterial(mm)}
                  className="w-full text-start p-3 rounded-control border border-border-subtle bg-surface-card hover:border-brand-primary hover:bg-surface-muted transition-colors flex justify-between items-center gap-3 focus-visible:outline-2 focus-visible:outline-brand-primary"
                >
                  <span className="flex flex-col min-w-0">
                    <span className="font-semibold text-ink">{mm.shortName || mm.name}</span>
                    {mm.shortName && mm.shortName !== mm.name && (
                      <span className="text-ink-muted text-xs">{mm.name}</span>
                    )}
                  </span>
                  <span className="flex items-center gap-2 shrink-0">
                    {mm.worksOfIds?.includes(materialModal.worksOfId) && <Badge tone="success">مرتبط بالقسم</Badge>}
                    <span className="font-semibold text-ink tabular-nums whitespace-nowrap text-end">
                      {formatCurrency(mm.defaultPrice)}
                      {mm.cardPrice !== undefined && (
                        <span className="block text-[11px] font-normal text-ink-muted">
                          متوسط التكلفة{mm.cardPrice !== mm.defaultPrice ? ` · السعر ${formatCurrency(mm.cardPrice)}` : ''}
                        </span>
                      )}
                    </span>
                  </span>
                </button>
              </li>
            ))}

            {modalSearch.trim() !== '' && !hasExactMatch && (
              <li>
                <button
                  type="button"
                  onClick={() => {
                    onChangeNewMatForm({
                      name: modalSearch.trim(),
                      shortName: modalSearch.trim(),
                      defaultPrice: '',
                      unit: 'قطعة',
                    });
                    onShowNewForm(true);
                  }}
                  className="w-full text-start p-3 rounded-control border border-dashed border-brand-primary bg-brand-soft hover:bg-brand-soft-strong transition-colors flex items-center gap-3 focus-visible:outline-2 focus-visible:outline-brand-primary"
                >
                  <span className="bg-brand-primary text-white p-2 rounded-control">
                    <Plus className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <span>
                    <span className="block font-semibold text-brand-ink">إضافة كصنف جديد واعتماده</span>
                    <span className="block text-sm text-ink">{modalSearch.trim()}</span>
                  </span>
                </button>
              </li>
            )}
          </ul>

          {activeModalSuggestions.length === 0 && modalSearch.trim() === '' && (
            <p className="text-center p-6 text-sm text-ink-muted">اكتب للبحث عن المواد...</p>
          )}
        </div>
      )}
    </Modal>
  );
};
