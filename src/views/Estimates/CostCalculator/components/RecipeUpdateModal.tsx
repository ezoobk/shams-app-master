import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { Button } from '../../../../components/ui/Button';
import { Select } from '../../../../components/ui/Field';
import { Modal } from '../../../../components/ui/Modal';
import type { WorkTemplate, WorksOf } from '../../../../types';
import { isRecipeDiffEmpty, type RecipeChoices, type RecipeDiff } from '../utils/templateRecipe';

export interface RecipeUpdatePromptProps {
  templateName: string;
  onReview: () => void;
  onLater: () => void;
}

/** Shown once when an estimate is opened whose template changed since it was built or last updated. */
export const RecipeUpdatePrompt: React.FC<RecipeUpdatePromptProps> = ({ templateName, onReview, onLater }) => (
  <Modal
    isOpen
    onClose={onLater}
    size="sm"
    title="تم تعديل القالب"
    description={`تم تعديل قالب «${templateName}» منذ إنشاء هذا التقدير أو آخر تحديث له. هل تريد تحديث الوصفة؟`}
    footer={
      <>
        <Button variant="secondary" onClick={onLater}>
          لاحقاً
        </Button>
        <Button onClick={onReview}>عرض التغييرات وتحديث</Button>
      </>
    }
  />
);

export interface RecipeUpdateModalProps {
  template: WorkTemplate;
  worksOf: WorksOf[];
  diff: RecipeDiff;
  choices: RecipeChoices;
  isWorkOrderContext: boolean;
  onChangeChoices: (choices: RecipeChoices) => void;
  onCancel: () => void;
  onConfirm: () => void;
}

/** What updating the recipe will change, with a choice for every filled row or section it would drop. */
export const RecipeUpdateModal: React.FC<RecipeUpdateModalProps> = ({
  template,
  worksOf,
  diff,
  choices,
  isWorkOrderContext,
  onChangeChoices,
  onCancel,
  onConfirm,
}) => {
  const sectionName = (id: string) => worksOf.find((w) => String(w.id) === String(id))?.name || 'قسم محذوف';
  const empty = isRecipeDiffEmpty(diff);
  const row = 'bg-surface-card p-3 rounded-control border border-border-subtle flex flex-col md:flex-row md:items-center gap-3';
  const list = 'list-disc ps-5 space-y-1 text-sm text-ink';
  const addsSections = diff.addedSections.length > 0;
  const dropsSections = diff.sectionsNotInTemplate.some((s) => !choices.keepSectionIds.has(s.worksOfId));

  return (
    <Modal
      isOpen
      onClose={onCancel}
      size="xl"
      closeOnBackdrop={false}
      title={`تحديث الوصفة من قالب «${template.name}»`}
      description="لا يتغير شيء قبل التأكيد، وبعد التأكيد يبقى التقدير غير محفوظ حتى تضغط «حفظ». المواد التي أدخلتها لا تُمسّ."
      footer={
        <>
          <Button variant="secondary" onClick={onCancel}>
            إلغاء
          </Button>
          <Button onClick={onConfirm}>{empty ? 'اعتماد النسخة الحالية' : 'تأكيد التحديث'}</Button>
        </>
      }
    >
      <div className="space-y-5">
        {empty && (
          <p className="text-sm text-ink">
            هيكل التقدير يطابق النسخة الحالية من القالب. التأكيد يسجّل التقدير على هذه النسخة فقط.
          </p>
        )}

        {(addsSections || diff.addedItems.length > 0) && (
          <section>
            <h3 className="font-bold text-ink text-sm mb-2">سيُضاف</h3>
            <ul className={list}>
              {diff.addedSections.map((id) => (
                <li key={`s-${id}`}>
                  مرحلة: <strong>{sectionName(id)}</strong>
                </li>
              ))}
              {diff.addedItems.map((it, i) => (
                <li key={`i-${i}`}>
                  بند: {sectionName(it.worksOfId)} ← <strong>{it.itemName}</strong>
                </li>
              ))}
            </ul>
          </section>
        )}

        {diff.refreshedRows.length > 0 && (
          <section>
            <h3 className="font-bold text-ink text-sm mb-2">بنود فارغة ستأخذ المادة والكمية الافتراضية الجديدة</h3>
            <ul className={list}>
              {diff.refreshedRows.map((r) => (
                <li key={String(r.rowId)}>
                  {sectionName(r.worksOfId)} ← {r.itemName}
                </li>
              ))}
            </ul>
          </section>
        )}

        {diff.removedEmptyRows.length > 0 && (
          <section>
            <h3 className="font-bold text-ink text-sm mb-2">بنود فارغة حُذفت من القالب وستُحذف</h3>
            <ul className={list}>
              {diff.removedEmptyRows.map((r) => (
                <li key={String(r.rowId)}>
                  {sectionName(r.worksOfId)} ← {r.itemName}
                </li>
              ))}
            </ul>
          </section>
        )}

        {diff.removedFilledRows.length > 0 && (
          <section>
            <h3 className="font-bold text-ink text-sm mb-2">بنود فيها مواد وحُذفت من القالب</h3>
            <ul className="space-y-2">
              {diff.removedFilledRows.map((r) => {
                const drop = choices.dropFilledRowIds.has(r.rowId);
                return (
                  <li key={String(r.rowId)} className={row}>
                    <div className="flex-1">
                      <div className="font-semibold text-ink">{r.itemName}</div>
                      <div className="text-xs text-ink-muted">
                        {sectionName(r.worksOfId)}
                        {r.materialName ? ` · ${r.materialName}` : ''}
                      </div>
                    </div>
                    <Select
                      aria-label={`إجراء البند ${r.itemName}`}
                      className="md:w-auto text-sm"
                      value={drop ? 'drop' : 'keep'}
                      onChange={(e) => {
                        const next = new Set(choices.dropFilledRowIds);
                        if (e.target.value === 'drop') next.add(r.rowId);
                        else next.delete(r.rowId);
                        onChangeChoices({ ...choices, dropFilledRowIds: next });
                      }}
                    >
                      <option value="keep">إبقاء البند ومادته في التقدير</option>
                      <option value="drop">حذف البند ومادته</option>
                    </Select>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {diff.sectionsNotInTemplate.length > 0 && (
          <section>
            <h3 className="font-bold text-ink text-sm mb-2">أقسام في التقدير ليست في القالب</h3>
            <p className="text-xs text-ink-muted mb-2">
              إما حُذفت من القالب، أو أضفتها لهذا التقدير يدوياً.
            </p>
            <ul className="space-y-2">
              {diff.sectionsNotInTemplate.map((s) => {
                const keep = choices.keepSectionIds.has(s.worksOfId);
                return (
                  <li key={s.worksOfId} className={row}>
                    <div className="flex-1">
                      <div className="font-semibold text-ink">{sectionName(s.worksOfId)}</div>
                      <div className="text-xs text-ink-muted tabular-nums">
                        {s.filledCount > 0 ? `${s.filledCount} بنود فيها مواد` : 'لا توجد مواد'}
                      </div>
                    </div>
                    <Select
                      aria-label={`إجراء القسم ${sectionName(s.worksOfId)}`}
                      className="md:w-auto text-sm"
                      value={keep ? 'keep' : 'drop'}
                      onChange={(e) => {
                        const next = new Set(choices.keepSectionIds);
                        if (e.target.value === 'keep') next.add(s.worksOfId);
                        else next.delete(s.worksOfId);
                        onChangeChoices({ ...choices, keepSectionIds: next });
                      }}
                    >
                      <option value="keep">إبقاء القسم في آخر المراحل</option>
                      <option value="drop">حذف القسم بمواده</option>
                    </Select>
                  </li>
                );
              })}
            </ul>
          </section>
        )}

        {diff.orderChanged && (
          <section>
            <h3 className="font-bold text-ink text-sm mb-2">ترتيب المراحل سيتبع القالب</h3>
            <p className="text-sm text-ink">
              {(template.sections || [])
                .map((s) => sectionName(String(s.worksOfId)))
                .join(' ← ')}
            </p>
          </section>
        )}

        {isWorkOrderContext && (addsSections || dropsSections || diff.removedFilledRows.length > 0) && (
          <div className="flex gap-2 rounded-control bg-warning-soft text-warning-ink p-3 text-sm">
            <AlertTriangle className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
            <div>
              هذا التقدير مفتوح من أمر تصنيع. عند الحفظ:
              {addsSections && <div>• المرحلة الجديدة تعيد الأمر إلى «قيد التصنيع» إن كان جاهزاً.</div>}
              {dropsSections && <div>• المرحلة المحذوفة تُحذف حالتها من الأمر.</div>}
              <div>• القسم الذي تغيّرت موادّه يعود غير مكتمل، كما يحدث عند تعديل المواد.</div>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
};
