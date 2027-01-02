import { useResponsiveViewMode } from '../../hooks/useResponsiveViewMode';
import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useMaterials } from '../../context/MaterialsContext';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';
import { PageContainer } from '../../components/ui/PageContainer';
import { PageHeader } from '../../components/ui/PageHeader';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { Field, Input } from '../../components/ui/Field';
import { WorkTagChips } from './components/WorkTagChips';
import { Package, Plus, List, Grid, ChevronDown, ChevronsDownUp, ChevronsUpDown, FileText, FileCheck, Layers } from 'lucide-react';
import type { Invoice, MasterMaterial } from '../../types';
import { MaterialsCardsGrid } from './components/MaterialsCardsGrid';
import { MaterialsTable, type MaterialSortKey } from './components/MaterialsTable';
import { useSubscription } from '../../context/SubscriptionContext';
import { CompositeMaterialModal } from './components/CompositeMaterialModal';
import { PriceTiersModal } from './components/PriceTiersModal';
import { UnitSelect } from '../../components/ui/UnitSelect';
import { NEGATIVE_PRICE_ERROR } from '../../config/linePricing';
import { findCompositesUsing, isCompositeKind } from '../../config/compositeMaterials';

interface MaterialsViewProps {
  setActiveTab?: (tab: string) => void;
  setViewState?: (state: string, targetTab?: string) => void;
  setEditingInvoice?: (inv: Invoice | null) => void;
}

export const MaterialsView = ({ setViewState, setEditingInvoice }: MaterialsViewProps) => {
    const { masterMaterials, setMasterMaterials, worksOf } = useMaterials();
    const { hasPermission } = useAuth();
    const { hasFeature, isLoading: subLoading } = useSubscription();
    const toast = useToast();
    const confirm = useConfirm();
  const [viewMode, setViewMode] = useResponsiveViewMode('materials_viewMode', 'table');
    const [editingId, setEditingId] = useState<string | number | null>(null);
    const [editForm, setEditForm] = useState<{ name: string; shortName: string; price: string | number; unit: string; unitCode: string | null }>({ name: '', shortName: '', price: '', unit: '', unitCode: null });
    const [newMatForm, setNewMatForm] = useState<{ name: string; shortName: string; price: string; unit: string; unitCode: string | null; worksOfIds: string[] }>({ name: '', shortName: '', price: '', unit: 'قطعة', unitCode: 'pcs', worksOfIds: [] });
    
    const [sortConfig, setSortConfig] = useState<{ key: MaterialSortKey | null; direction: 'asc' | 'desc' }>({ key: null, direction: 'asc' });
    const [expandedSections, setExpandedSections] = useState<string[]>([]);
    const [taggingId, setTaggingId] = useState<string | number | null>(null);
    /** undefined = closed, null = creating, material = editing that kit. */
    const [compositeTarget, setCompositeTarget] = useState<MasterMaterial | null | undefined>(undefined);

    const [tiersTarget, setTiersTarget] = useState<MasterMaterial | null>(null);

    const saveTiers = async (mat: MasterMaterial): Promise<boolean> => {
      if (!hasPermission('materials', 'edit')) {
        toast.error('ليس لديك صلاحية للتعديل');
        return false;
      }
      const res = await setMasterMaterials(masterMaterials.map((m) => (m.id === mat.id ? mat : m)));
      if (!res.success) {
        toast.error(res.error || 'تعذّر حفظ الأسعار');
        return false;
      }
      toast.success('تم حفظ أسعار الدرجات');
      return true;
    };

    const saveComposite = async (kit: MasterMaterial): Promise<boolean> => {
      const exists = masterMaterials.some((m) => m.id === kit.id);
      if (!hasPermission('materials', exists ? 'edit' : 'create')) {
        toast.error('ليس لديك صلاحية لحفظ المادة');
        return false;
      }
      const res = await setMasterMaterials(exists ? masterMaterials.map((m) => (m.id === kit.id ? kit : m)) : [...masterMaterials, kit]);
      if (!res.success) {
        toast.error(res.error || 'تعذّر حفظ المادة المركبة');
        return false;
      }
      toast.success(exists ? 'تم حفظ تعديل المادة المركبة' : 'تمت إضافة المادة المركبة');
      return true;
    };

    const startEdit = (mm: MasterMaterial) => {
      if (isCompositeKind(mm.kind)) {
        setCompositeTarget(mm);
        return;
      }
      setEditingId(mm.id);
      setEditForm({
        name: mm.name,
        shortName: mm.shortName || '',
        price: mm.defaultPrice,
        unit: mm.unit || '',
        unitCode: mm.unitCode ?? null,
      });
    };

    const requestSort = (key: MaterialSortKey) => {
      let direction: 'asc' | 'desc' = 'asc';
      if (sortConfig.key === key && sortConfig.direction === 'asc') direction = 'desc';
      setSortConfig({ key, direction });
    };

    const sortedAndFilteredMaterials = React.useMemo(() => {
      const result = [...masterMaterials];
      if (sortConfig.key) {
        const sortKey = sortConfig.key;
        result.sort((a, b) => {
          let aVal: string | number = a[sortKey] ?? '';
          let bVal: string | number = b[sortKey] ?? '';
          if (typeof aVal === 'string') aVal = aVal.toLowerCase();
          if (typeof bVal === 'string') bVal = bVal.toLowerCase();
          if (aVal < bVal) return sortConfig.direction === 'asc' ? -1 : 1;
          if (aVal > bVal) return sortConfig.direction === 'asc' ? 1 : -1;
          return 0;
        });
      }
      return result;
    }, [masterMaterials, sortConfig]);

    const toggleTag = (matId: string | number, workId: string) => {
      if (!hasPermission('materials', 'edit')) {
        toast.error('ليس لديك صلاحية لتعديل تصنيفات المواد.');
        return;
      }
      setMasterMaterials(masterMaterials.map(m => {
        if (m.id === matId) {
          const currentTags = m.worksOfIds || [];
          const newTags = currentTags.includes(workId) ? currentTags.filter(id => id !== workId) : [...currentTags, workId];
          return { ...m, worksOfIds: newTags };
        }
        return m;
      }));
    };

    const isValidPrice = (price: string | number) => {
      if (Number(price) >= 0) return true;
      toast.error(NEGATIVE_PRICE_ERROR);
      return false;
    };

    const addMaterial = () => { 
      if (!hasPermission('materials', 'create')) {
        toast.error('ليس لديك صلاحية لإضافة مادة');
        return;
      }
      if (!newMatForm.name || !newMatForm.price) return;
      if (!isValidPrice(newMatForm.price)) return;
      
      const finalTags = [...newMatForm.worksOfIds];

      setMasterMaterials([...masterMaterials, { 
        id: Date.now(), 
        name: newMatForm.name, 
        shortName: newMatForm.shortName, 
        defaultPrice: Number(newMatForm.price), 
        unit: newMatForm.unit || 'قطعة',
        unitCode: newMatForm.unit ? newMatForm.unitCode : 'pcs',
        worksOfIds: finalTags
      }]);
      setNewMatForm({ name: '', shortName: '', price: '', unit: 'قطعة', unitCode: 'pcs', worksOfIds: [] });
      toast.success('تم إضافة المادة بنجاح');
    };

    const saveEdit = (id: string | number) => { 
      if (!hasPermission('materials', 'edit')) {
        toast.error('ليس لديك صلاحية للتعديل');
        return;
      }
      if (!isValidPrice(editForm.price)) return;
      const newPrice = Number(editForm.price);
      setMasterMaterials(masterMaterials.map(mm => mm.id === id ? { ...mm, name: editForm.name, shortName: editForm.shortName, defaultPrice: newPrice, unit: editForm.unit, unitCode: editForm.unitCode } : mm));
      setEditingId(null);
      toast.success('تم حفظ تعديل المادة');
    };

    const handleDeleteMaterial = async (mat: MasterMaterial) => {
      const usedBy = findCompositesUsing(masterMaterials, [String(mat.id)]);
      if (usedBy.length > 0) {
        toast.error(`لا يمكن حذف «${mat.name}» لأنها مكوّن في: ${usedBy.slice(0, 3).map((u) => `«${u.name}»`).join('، ')}. احذفها من مكوناتها أولاً.`);
        return;
      }
      const ok = await confirm({
        title: 'حذف المادة',
        message: `هل أنت متأكد من حذف المادة "${mat.name}"؟`,
        confirmLabel: 'حذف',
        variant: 'danger',
      });
      if (!ok) return;
      const res = await setMasterMaterials(masterMaterials.filter(m => m.id !== mat.id));
      if (!res.success) {
        toast.error(res.error || 'تعذّر حذف المادة');
        return;
      }
      toast.success('تم حذف المادة');
    };

    const toggleSection = (id: string) => {
      setExpandedSections(prev => prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]);
    };

    const renderMaterialsBlock = (mats: MasterMaterial[]) => {
      if (mats.length === 0) return <div className="p-8 text-center text-ink-muted">لا توجد مواد مضافة في هذا القسم.</div>;

      return viewMode === 'table' ? (
        <MaterialsTable
          materials={mats}
          worksOf={worksOf}
          sortConfig={sortConfig}
          onRequestSort={requestSort}
          editingId={editingId}
          editForm={editForm}
          setEditForm={setEditForm}
          taggingId={taggingId}
          setTaggingId={setTaggingId}
          canEdit={hasPermission('materials', 'edit')}
          canDelete={hasPermission('materials', 'delete')}
          onSaveEdit={saveEdit}
          onCancelEdit={() => setEditingId(null)}
          onStartEdit={startEdit}
          onDelete={(mm) => void handleDeleteMaterial(mm)}
          onToggleTag={toggleTag}
          onEditTiers={setTiersTarget}
        />
      ) : (
        <MaterialsCardsGrid
          materials={mats}
          worksOf={worksOf}
          editingId={editingId}
          editForm={editForm}
          setEditForm={setEditForm}
          taggingId={taggingId}
          setTaggingId={setTaggingId}
          canEdit={hasPermission('materials', 'edit')}
          canDelete={hasPermission('materials', 'delete')}
          onSaveEdit={saveEdit}
          onCancelEdit={() => setEditingId(null)}
          onStartEdit={startEdit}
          onDelete={(mm) => void handleDeleteMaterial(mm)}
          onToggleTag={toggleTag}
          onEditTiers={setTiersTarget}
        />
      );
    };

    const handleCreateMaterialInvoice = (type: 'مبدئية' | 'نهائية') => {
      if (!hasPermission('invoices', 'create')) {
        toast.error('ليس لديك صلاحية لإنشاء فواتير صادرة');
        return;
      }
      const newInvoice: Invoice = {
        id: '',
        date: '',
        isDraft: true,
        type,
        isMaterialsInvoice: true,
        sourceTab: 'materials',
        customerName: '',
        items: [],
        total: 0,
        discount: 0,
        netTotal: 0,
        notes: '',
        terms: ''
      };
      if (setEditingInvoice) setEditingInvoice(newInvoice);
      if (setViewState) setViewState('edit_invoice');
    };

    const categoriesToRender = [
      ...worksOf.map(w => ({ id: w.id, name: w.name, materials: sortedAndFilteredMaterials.filter(m => m.worksOfIds?.includes(w.id)) })),
      { id: 'uncategorized', name: 'مواد غير مصنفة', materials: sortedAndFilteredMaterials.filter(m => !m.worksOfIds || m.worksOfIds.length === 0) }
    ].filter(cat => cat.materials.length > 0);
    const canCreateMaterial = hasPermission('materials', 'create');
    const compositeInPlan = subLoading || hasFeature('composite_materials');
    const canCreateInvoice = hasPermission('invoices', 'create');
    const allExpanded = categoriesToRender.length > 0 && categoriesToRender.every((c) => expandedSections.includes(c.id));

    return (
      <PageContainer>
        <PageHeader
          title="إدارة المواد الخام"
          subtitle="أسعار المواد ووحداتها، وربطها بأقسام العمل"
          icon={Package}
          actions={
            <>
              <div role="group" aria-label="طريقة العرض" className="flex p-0.5 rounded-control bg-surface-muted">
                {([
                  { mode: 'table', icon: List, label: 'عرض كجدول' },
                  { mode: 'cards', icon: Grid, label: 'عرض كبطاقات' },
                ] as const).map(({ mode, icon: Icon, label }) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setViewMode(mode)}
                    aria-pressed={viewMode === mode}
                    aria-label={label}
                    title={label}
                    className={`h-9 w-9 flex items-center justify-center rounded-control transition-colors ${
                      viewMode === mode ? 'bg-surface-card shadow-card text-brand-primary' : 'text-ink-muted hover:text-ink'
                    }`}
                  >
                    <Icon className="w-4 h-4" aria-hidden="true" />
                  </button>
                ))}
              </div>
              {canCreateMaterial && compositeInPlan && (
                <Button variant="secondary" icon={Layers} data-guide="mat-composite" onClick={() => setCompositeTarget(null)} title="مادة تتكون من عدة مواد، ويُحسب سعرها تلقائياً">
                  مادة مركبة جديدة
                </Button>
              )}
              {canCreateInvoice && (
                <>
                  <Button variant="secondary" icon={FileText} onClick={() => handleCreateMaterialInvoice('مبدئية')}>
                    فاتورة مبدئية لبيع مواد
                  </Button>
                  <Button icon={FileCheck} onClick={() => handleCreateMaterialInvoice('نهائية')}>
                    فاتورة نهائية لبيع مواد
                  </Button>
                </>
              )}
            </>
          }
        />

        {canCreateMaterial && (
          <Card data-guide="mat-new">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                addMaterial();
              }}
            >
              <h2 className="text-base font-bold text-ink mb-3">إضافة مادة جديدة</h2>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1.3fr)_minmax(0,1fr)_auto] gap-3 lg:items-end">
                <Field label="الاسم الكامل للمادة" required>
                  {({ id }) => <Input id={id} type="text" value={newMatForm.name} onChange={(e) => setNewMatForm({ ...newMatForm, name: e.target.value })} />}
                </Field>
                <Field label="الاسم المختصر">
                  {({ id }) => <Input id={id} type="text" value={newMatForm.shortName} onChange={(e) => setNewMatForm({ ...newMatForm, shortName: e.target.value })} />}
                </Field>
                <div className="flex flex-col gap-1.5">
                  <span className="text-sm font-medium text-ink">الوحدة</span>
                  <UnitSelect unit={newMatForm.unit} unitCode={newMatForm.unitCode} onChange={(u) => setNewMatForm({ ...newMatForm, ...u })} />
                </div>
                <Field label="السعر" required>
                  {({ id }) => (
                    <Input id={id} type="number" min="0" step="any" dir="ltr" value={newMatForm.price} onChange={(e) => setNewMatForm({ ...newMatForm, price: e.target.value })} />
                  )}
                </Field>
                <Button type="submit" icon={Plus} disabled={!newMatForm.name || !newMatForm.price} className="w-full lg:w-auto">
                  إضافة
                </Button>
              </div>
              {newMatForm.name.trim().length > 0 && (
                <WorkTagChips
                  className="mt-4 pt-4 border-t border-border-subtle"
                  worksOf={worksOf}
                  selectedIds={newMatForm.worksOfIds}
                  onToggle={(workId) => {
                    const ids = newMatForm.worksOfIds;
                    setNewMatForm({ ...newMatForm, worksOfIds: ids.includes(workId) ? ids.filter((x) => x !== workId) : [...ids, workId] });
                  }}
                  label="اختر أقسام العمل التي تنتمي إليها هذه المادة لتسهيل البحث عنها:"
                />
              )}
            </form>
          </Card>
        )}

        {categoriesToRender.length > 0 && (
          <div className="flex items-center justify-between gap-3">
            <span className="text-sm text-ink-muted font-bold">
              {categoriesToRender.length} أقسام · {masterMaterials.length} مادة
            </span>
            <Button
              variant="ghost"
              size="sm"
              icon={allExpanded ? ChevronsDownUp : ChevronsUpDown}
              onClick={() => setExpandedSections(allExpanded ? [] : categoriesToRender.map((c) => c.id))}
            >
              {allExpanded ? 'طي الكل' : 'عرض الكل'}
            </Button>
          </div>
        )}

        <div data-guide="mat-list" className="space-y-3">
          {categoriesToRender.map((category) => {
            const open = expandedSections.includes(category.id);
            const panelId = `materials-section-${category.id}`;
            return (
              <Card flush key={category.id}>
                <button
                  type="button"
                  onClick={() => toggleSection(category.id)}
                  aria-expanded={open}
                  aria-controls={panelId}
                  className="w-full flex items-center justify-between gap-3 px-4 py-3.5 hover:bg-surface-muted/60 transition-colors text-start focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-primary"
                >
                  <span className="flex items-center gap-3 min-w-0">
                    <Package className="w-5 h-5 text-brand-primary shrink-0" aria-hidden="true" />
                    <span className="font-bold text-ink text-base truncate">{category.name}</span>
                    <Badge tone={category.id === 'uncategorized' ? 'warning' : 'neutral'} className="tabular-nums shrink-0">
                      {category.materials.length} مواد
                    </Badge>
                  </span>
                  <ChevronDown className={`w-5 h-5 text-ink-muted shrink-0 transition-transform ${open ? 'rotate-180' : ''}`} aria-hidden="true" />
                </button>
                {open && (
                  <div id={panelId} className="border-t border-border-subtle">
                    {renderMaterialsBlock(category.materials)}
                  </div>
                )}
              </Card>
            );
          })}
          {categoriesToRender.length === 0 && <EmptyState icon={Package} title="لا توجد مواد مضافة حتى الآن." />}
        </div>

        {tiersTarget && <PriceTiersModal material={tiersTarget} onClose={() => setTiersTarget(null)} onSave={saveTiers} />}
        {compositeTarget !== undefined && (
          <CompositeMaterialModal
            material={compositeTarget}
            materials={masterMaterials}
            onClose={() => setCompositeTarget(undefined)}
            onSave={saveComposite}
          />
        )}
      </PageContainer>
    );
  };
