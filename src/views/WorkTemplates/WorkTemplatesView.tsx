import { useEffect, useMemo, useState } from 'react';
import { ArrowDown, ArrowUp, Copy, LayoutTemplate, Plus, Save, Trash2, Undo2 } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useConfirm } from '../../context/ConfirmContext';
import { useEstimates } from '../../context/EstimatesContext';
import { useMaterials } from '../../context/MaterialsContext';
import { useToast } from '../../context/ToastContext';
import { PageContainer } from '../../components/ui/PageContainer';
import { PageHeader } from '../../components/ui/PageHeader';
import { Badge } from '../../components/ui/Badge';
import { Button, IconButton } from '../../components/ui/Button';
import { Card, CardHeader } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { Field, Input, Select } from '../../components/ui/Field';
import type { WorkTemplate, WorkTemplateItem } from '../../types';
import { TemplateSectionCard } from './components/TemplateSectionCard';
import {
  copyTemplateName,
  finalizeTemplate,
  isTemplateNameTaken,
  moveInArray,
  newTemplateSection,
  pruneTemplateSections,
  templateStructureKey,
  toggleTemplateItem,
} from './workTemplateUtils';

const sameDraft = (a: WorkTemplate | null, b: WorkTemplate | undefined) =>
  !a ||
  !b ||
  (a.name === b.name &&
    (a.categoryId || null) === (b.categoryId || null) &&
    (a.defaultProfitPercentage ?? null) === (b.defaultProfitPercentage ?? null) &&
    (a.isActive !== false) === (b.isActive !== false) &&
    templateStructureKey(a.sections || []) === templateStructureKey(b.sections || []));

/**
 * Work templates: each kind of job the company does, as an ordered pick of its shared sections and items.
 * Estimates built from a template load only these (docs/design/work-templates.md).
 */
export const WorkTemplatesView = () => {
  const { workTemplates, setWorkTemplates, estimateCategories } = useEstimates();
  const { worksOf, masterItems, masterMaterials } = useMaterials();
  const { hasPermission } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();

  const canCreate = hasPermission('workTemplates', 'create');
  const canEdit = hasPermission('workTemplates', 'edit');
  const canDelete = hasPermission('workTemplates', 'delete');

  const templates = useMemo(
    () => [...workTemplates].sort((a, b) => (a.orderIndex ?? 0) - (b.orderIndex ?? 0)),
    [workTemplates]
  );
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<WorkTemplate | null>(null);
  const [newName, setNewName] = useState('');
  const [sectionToAdd, setSectionToAdd] = useState('');

  const selected = templates.find((t) => t.id === selectedId);
  const isDirty = Boolean(draft && selected && !sameDraft(draft, selected));

  // Open the chosen template as a draft, without sections or items since removed from the library.
  useEffect(() => {
    if (!selected) {
      setDraft(null);
      return;
    }
    setDraft((prev) =>
      prev && prev.id === selected.id
        ? prev
        : { ...selected, sections: pruneTemplateSections(selected.sections || [], worksOf, masterItems) }
    );
  }, [selected, worksOf, masterItems]);

  const worksOfName = (id: string) => worksOf.find((w) => String(w.id) === String(id))?.name || 'قسم محذوف';
  const usedSectionIds = new Set((draft?.sections || []).map((s) => String(s.worksOfId)));
  const availableSections = worksOf.filter((w) => !usedSectionIds.has(String(w.id)));

  const confirmDiscard = async () => {
    if (!isDirty) return true;
    return confirm({
      title: 'تغييرات غير محفوظة',
      message: `لم تُحفظ تعديلات القالب «${selected?.name}». هل تريد تجاهلها؟`,
      confirmLabel: 'تجاهل التعديلات',
      variant: 'danger',
    });
  };

  const selectTemplate = async (id: string) => {
    if (id === selectedId) return;
    if (!(await confirmDiscard())) return;
    setDraft(null);
    setSelectedId(id);
  };

  const addTemplate = async () => {
    if (!canCreate) {
      toast.error('ليس لديك صلاحية لإضافة قالب');
      return;
    }
    const name = newName.trim();
    if (!name) return;
    if (isTemplateNameTaken(name, templates)) {
      toast.warning('يوجد قالب بنفس الاسم.');
      return;
    }
    if (!(await confirmDiscard())) return;
    const template: WorkTemplate = {
      id: `TPL${Date.now()}`,
      name,
      categoryId: null,
      sections: [],
      defaultProfitPercentage: null,
      isActive: true,
      orderIndex: templates.length,
      version: 1,
    };
    setWorkTemplates([...workTemplates, template]);
    setNewName('');
    setDraft(null);
    setSelectedId(template.id);
    toast.success('تم إنشاء القالب. اختر الأقسام التي يمر بها هذا العمل.');
  };

  const copyTemplate = async (source: WorkTemplate) => {
    if (!canCreate) return;
    if (!(await confirmDiscard())) return;
    const template: WorkTemplate = {
      ...source,
      id: `TPL${Date.now()}`,
      name: copyTemplateName(source.name, templates.map((t) => t.name)),
      sections: pruneTemplateSections(source.sections || [], worksOf, masterItems),
      orderIndex: templates.length,
      version: 1,
    };
    setWorkTemplates([...workTemplates, template]);
    setDraft(null);
    setSelectedId(template.id);
    toast.success(`تم نسخ القالب باسم «${template.name}»`);
  };

  const deleteTemplate = async (template: WorkTemplate) => {
    if (!canDelete) return;
    const ok = await confirm({
      title: 'حذف القالب',
      message: `هل تريد حذف القالب «${template.name}»؟\nالتقديرات وأوامر التصنيع التي بُنيت منه تبقى كما هي.`,
      confirmLabel: 'حذف',
      variant: 'danger',
    });
    if (!ok) return;
    setWorkTemplates(workTemplates.filter((t) => t.id !== template.id));
    if (selectedId === template.id) {
      setSelectedId(null);
      setDraft(null);
    }
    toast.success('تم حذف القالب');
  };

  const moveTemplate = (index: number, direction: 'up' | 'down') => {
    if (!canEdit) return;
    setWorkTemplates(moveInArray(templates, index, direction).map((t, i) => ({ ...t, orderIndex: i })));
  };

  const saveDraft = () => {
    if (!draft || !selected || !canEdit) return;
    if (!draft.name.trim()) {
      toast.warning('اكتب اسم القالب.');
      return;
    }
    if (isTemplateNameTaken(draft.name, templates, draft.id)) {
      toast.warning('يوجد قالب آخر بنفس الاسم.');
      return;
    }
    const saved = finalizeTemplate(draft, selected, worksOf, masterItems);
    setWorkTemplates(workTemplates.map((t) => (t.id === saved.id ? saved : t)));
    setDraft(saved);
    toast.success('تم حفظ القالب');
  };

  const patchDraft = (patch: Partial<WorkTemplate>) => setDraft((d) => (d ? { ...d, ...patch } : d));
  const patchSections = (fn: (sections: WorkTemplate['sections']) => WorkTemplate['sections']) =>
    setDraft((d) => (d ? { ...d, sections: fn(d.sections || []) } : d));

  const addSection = () => {
    if (!sectionToAdd) return;
    patchSections((sections) => [...sections, newTemplateSection(sectionToAdd, masterItems)]);
    setSectionToAdd('');
  };

  const changeItem = (sectionIndex: number, masterItemId: string, patch: Partial<WorkTemplateItem>) =>
    patchSections((sections) =>
      sections.map((s, i) =>
        i === sectionIndex
          ? { ...s, items: s.items.map((it) => (String(it.masterItemId) === masterItemId ? { ...it, ...patch } : it)) }
          : s
      )
    );

  return (
    <PageContainer>
      <PageHeader
        title="قوالب الأعمال"
        subtitle="عرّف كل نوع عمل تقوم به: المراحل التي يمر بها، والبنود والمواد المعتادة في كل مرحلة"
        icon={LayoutTemplate}
      />

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] gap-5 items-start">
        <section aria-labelledby="templates-list-title" className="space-y-4 min-w-0">
          <h2 id="templates-list-title" className="text-base font-bold text-ink">
            القوالب <span className="text-ink-muted font-normal tabular-nums">({templates.length})</span>
          </h2>
          {canCreate && (
            <Card>
              <form
                className="flex flex-col sm:flex-row gap-3 sm:items-end"
                onSubmit={(e) => {
                  e.preventDefault();
                  void addTemplate();
                }}
              >
                <Field label="اسم نوع العمل" hint="مثال: مطبخ، باب داخلي، واجهة" className="flex-1">
                  {({ id, describedBy }) => (
                    <Input id={id} aria-describedby={describedBy} value={newName} onChange={(e) => setNewName(e.target.value)} />
                  )}
                </Field>
                <Button type="submit" icon={Plus} disabled={!newName.trim()} className="w-full sm:w-auto sm:mb-5">
                  إضافة قالب
                </Button>
              </form>
            </Card>
          )}

          {templates.length === 0 ? (
            <EmptyState
              icon={LayoutTemplate}
              title="لا توجد قوالب بعد"
              description="أضف قالباً لكل نوع عمل، مثل «مطبخ» أو «باب داخلي»، ثم اختر أقسامه وبنوده."
            />
          ) : (
            <Card flush>
              <ul className="divide-y divide-border-subtle">
                {templates.map((t, idx) => {
                  const isSelected = t.id === selectedId;
                  return (
                    <li
                      key={t.id}
                      className={`flex items-center gap-2 px-3 py-2.5 border-s-4 ${
                        isSelected ? 'bg-brand-soft/60 border-s-brand-primary' : 'border-s-transparent hover:bg-surface-muted/60'
                      }`}
                    >
                      <button
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => void selectTemplate(t.id)}
                        className="flex-1 min-w-0 text-start rounded-control px-1 py-1 focus-visible:outline-2 focus-visible:outline-brand-primary"
                      >
                        <span className="block font-bold text-ink truncate">{t.name}</span>
                        <span className="flex flex-wrap gap-1.5 mt-1">
                          <Badge tone={isSelected ? 'brand' : 'neutral'} className="tabular-nums">
                            {(t.sections || []).length} مراحل
                          </Badge>
                          {t.isActive === false && <Badge tone="warning">موقوف</Badge>}
                        </span>
                      </button>
                      <div className="flex gap-1 shrink-0">
                        {canEdit && (
                          <>
                            <IconButton icon={ArrowUp} size="sm" label={`تحريك ${t.name} لأعلى`} disabled={idx === 0} onClick={() => moveTemplate(idx, 'up')} />
                            <IconButton icon={ArrowDown} size="sm" label={`تحريك ${t.name} لأسفل`} disabled={idx === templates.length - 1} onClick={() => moveTemplate(idx, 'down')} />
                          </>
                        )}
                        {canCreate && <IconButton icon={Copy} size="sm" label={`نسخ ${t.name}`} onClick={() => void copyTemplate(t)} />}
                        {canDelete && (
                          <IconButton icon={Trash2} size="sm" variant="danger" label={`حذف ${t.name}`} onClick={() => void deleteTemplate(t)} />
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            </Card>
          )}
        </section>

        <section aria-labelledby="template-editor-title" className="space-y-4 min-w-0">
          <h2 id="template-editor-title" className="sr-only">
            تفاصيل القالب
          </h2>
          {!draft ? (
            <EmptyState
              icon={LayoutTemplate}
              title="اختر قالباً من القائمة"
              description="تظهر هنا مراحل القالب وبنوده، ويمكنك ترتيبها واختيار المواد المعتادة."
            />
          ) : (
            <>
              <Card>
                <CardHeader
                  title={draft.name || 'قالب بدون اسم'}
                  description={`النسخة ${selected?.version ?? 1}. تعديل المراحل أو البنود يُنشئ نسخة جديدة، والتقديرات القديمة تبقى على نسختها حتى يحدّثها المستخدم.`}
                  actions={
                    canEdit && (
                      <div className="flex gap-2">
                        <Button
                          variant="secondary"
                          icon={Undo2}
                          disabled={!isDirty}
                          onClick={() =>
                            selected &&
                            setDraft({ ...selected, sections: pruneTemplateSections(selected.sections || [], worksOf, masterItems) })
                          }
                        >
                          تراجع
                        </Button>
                        <Button icon={Save} disabled={!isDirty} onClick={saveDraft}>
                          حفظ القالب
                        </Button>
                      </div>
                    )
                  }
                />
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-4">
                  <Field label="اسم القالب" required>
                    {({ id }) => (
                      <Input id={id} value={draft.name} disabled={!canEdit} onChange={(e) => patchDraft({ name: e.target.value })} />
                    )}
                  </Field>
                  <Field label="التصنيف الافتراضي للتقدير" hint="يُعيَّن تلقائياً عند بناء تقدير من هذا القالب">
                    {({ id, describedBy }) => (
                      <Select
                        id={id}
                        aria-describedby={describedBy}
                        value={draft.categoryId || ''}
                        disabled={!canEdit}
                        onChange={(e) => patchDraft({ categoryId: e.target.value || null })}
                      >
                        <option value="">بدون تصنيف</option>
                        {estimateCategories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </Select>
                    )}
                  </Field>
                  <Field label="نسبة الربح المعتادة %" hint="اتركها فارغة لاستخدام النسبة العامة">
                    {({ id, describedBy }) => (
                      <Input
                        id={id}
                        aria-describedby={describedBy}
                        type="number"
                        step="any"
                        inputMode="decimal"
                        className="tabular-nums"
                        value={draft.defaultProfitPercentage ?? ''}
                        disabled={!canEdit}
                        onChange={(e) =>
                          patchDraft({ defaultProfitPercentage: e.target.value === '' ? null : Number(e.target.value) })
                        }
                      />
                    )}
                  </Field>
                  <label className="flex items-center gap-2 self-center cursor-pointer">
                    <input
                      type="checkbox"
                      className="h-4 w-4 accent-brand-primary"
                      checked={draft.isActive !== false}
                      disabled={!canEdit}
                      onChange={(e) => patchDraft({ isActive: e.target.checked })}
                    />
                    <span className="text-sm font-semibold text-ink">متاح عند إنشاء تقدير جديد</span>
                  </label>
                </div>
              </Card>

              <Card>
                <CardHeader
                  title="مراحل العمل"
                  description="الأقسام التي يمر بها هذا العمل بالترتيب. أمر التصنيع يتابع هذه المراحل فقط."
                />
                {canEdit && (
                  <div className="flex flex-col sm:flex-row gap-2 mt-4">
                    <Select
                      aria-label="قسم لإضافته إلى القالب"
                      className="flex-1"
                      value={sectionToAdd}
                      onChange={(e) => setSectionToAdd(e.target.value)}
                      disabled={availableSections.length === 0}
                    >
                      <option value="">
                        {worksOf.length === 0
                          ? 'لا توجد أقسام في المكتبة، أضفها من «المواد ← أنواع الأعمال»'
                          : availableSections.length === 0
                            ? 'كل الأقسام مضافة'
                            : 'اختر قسماً لإضافته…'}
                      </option>
                      {availableSections.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.name}
                        </option>
                      ))}
                    </Select>
                    <Button icon={Plus} variant="soft" disabled={!sectionToAdd} onClick={addSection}>
                      إضافة مرحلة
                    </Button>
                  </div>
                )}
                {(draft.sections || []).length === 0 ? (
                  <p className="mt-4 text-sm text-ink-muted">لم تُضف مراحل بعد.</p>
                ) : (
                  <ol className="mt-4 space-y-3">
                    {draft.sections.map((section, idx) => (
                      <TemplateSectionCard
                        key={section.worksOfId}
                        section={section}
                        sectionName={worksOfName(section.worksOfId)}
                        index={idx}
                        count={draft.sections.length}
                        masterItems={masterItems}
                        masterMaterials={masterMaterials}
                        canEdit={canEdit}
                        onMove={(direction) => patchSections((sections) => moveInArray(sections, idx, direction))}
                        onRemove={() => patchSections((sections) => sections.filter((_, i) => i !== idx))}
                        onToggleItem={(itemId) =>
                          patchSections((sections) =>
                            sections.map((s, i) => (i === idx ? toggleTemplateItem(s, itemId, masterItems) : s))
                          )
                        }
                        onChangeItem={(itemId, patch) => changeItem(idx, itemId, patch)}
                      />
                    ))}
                  </ol>
                )}
              </Card>
            </>
          )}
        </section>
      </div>
    </PageContainer>
  );
};

