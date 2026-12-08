import { useResponsiveViewMode } from '../../hooks/useResponsiveViewMode';
import React, { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useMaterials } from '../../context/MaterialsContext';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';
import { PageContainer } from '../../components/ui/PageContainer';
import { Package, Plus, List, Grid, ArrowUp, ArrowDown, Settings, Check, FileText, FileCheck, Layers } from 'lucide-react';
import type { Invoice, MasterMaterial } from '../../types';
import { MaterialsCardsGrid } from './components/MaterialsCardsGrid';
import { MaterialsTable, type MaterialSortKey } from './components/MaterialsTable';
import { CompositeMaterialModal } from './components/CompositeMaterialModal';
import { PriceTiersModal } from './components/PriceTiersModal';
import { UnitSelect } from '../../components/ui/UnitSelect';
import { findCompositesUsing, isCompositeKind } from '../../config/compositeMaterials';

interface MaterialsViewProps {
  setActiveTab?: (tab: string) => void;
  setViewState?: (state: string, targetTab?: string) => void;
  setEditingInvoice?: (inv: Invoice | null) => void;
}

export const MaterialsView = ({ setViewState, setEditingInvoice }: MaterialsViewProps) => {
    const { masterMaterials, setMasterMaterials, worksOf } = useMaterials();
    const { hasPermission } = useAuth();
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

    const addMaterial = () => { 
      if (!hasPermission('materials', 'create')) {
        toast.error('ليس لديك صلاحية لإضافة مادة');
        return;
      }
      if (!newMatForm.name || !newMatForm.price) return;
      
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
      if (mats.length === 0) return <div className="p-8 text-center text-slate-500 font-bold bg-white">لا توجد مواد مضافة في هذا القسم.</div>;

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
    return (
      <PageContainer>
      <div className="bg-white p-3 sm:p-6 rounded-xl border border-slate-200 shadow-sm">
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-xl font-bold text-slate-800 flex items-center gap-2"><Settings className="w-6 h-6 text-slate-500" /> إدارة المواد الخام</h2>
            <div className="flex bg-slate-100 p-1 rounded-lg">
              <button onClick={() => setViewMode('table')} className={`p-1.5 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-md transition-colors ${viewMode === 'table' ? 'bg-white shadow-sm text-blue-600' : 'text-slate-500 hover:text-slate-700'}`} title="عرض كجدول"><List className="w-4 h-4" /></button>
              <button onClick={() => setViewMode('cards')} className={`p-1.5 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-md transition-colors ${viewMode === 'cards' ? 'bg-white shadow-sm text-blue-600' : 'text-slate-500 hover:text-slate-700'}`} title="عرض كبطاقات"><Grid className="w-4 h-4" /></button>
            </div>
          </div>

          <div className="flex items-center gap-2.5 flex-wrap">
            {hasPermission('materials', 'create') && (
              <button
                onClick={() => setCompositeTarget(null)}
                className="bg-amber-50 hover:bg-amber-100 text-amber-800 border border-amber-200 px-4 py-2 rounded-lg text-sm font-bold flex items-center gap-2 shadow-sm transition-all hover:shadow active:scale-95"
                title="مادة تتكون من عدة مواد، ويُحسب سعرها تلقائياً"
              >
                <Layers className="w-4 h-4 text-amber-600" />
                <span>مادة مركبة جديدة</span>
              </button>
            )}
            {hasPermission('invoices', 'create') && (
              <>
                <button
                  onClick={() => handleCreateMaterialInvoice('مبدئية')}
                  className="bg-indigo-50 hover:bg-indigo-100 text-indigo-700 border border-indigo-200 px-4 py-2 rounded-lg text-sm font-bold flex items-center gap-2 shadow-sm transition-all hover:shadow active:scale-95"
                  title="إنشاء فاتورة مبدئية لبيع مواد"
                >
                  <FileText className="w-4 h-4 text-indigo-600" />
                  <span>فاتورة مبدئية لبيع مواد</span>
                </button>
                <button
                  onClick={() => handleCreateMaterialInvoice('نهائية')}
                  className="bg-emerald-600 hover:bg-emerald-700 text-white px-4 py-2 rounded-lg text-sm font-bold flex items-center gap-2 shadow-sm transition-all hover:shadow active:scale-95"
                  title="إنشاء فاتورة نهائية لبيع مواد"
                >
                  <FileCheck className="w-4 h-4 text-emerald-100" />
                  <span>فاتورة نهائية لبيع مواد</span>
                </button>
              </>
            )}
          </div>
        </div>


        {hasPermission('materials', 'create') && <div className="mb-6 bg-slate-50 p-4 border border-slate-200 rounded-lg shadow-sm">
          <div className="flex flex-wrap md:flex-nowrap gap-2">
            <input type="text" placeholder="الاسم الكامل للمادة (مطلوب)" className="flex-1 p-2 border border-slate-300 rounded outline-none min-w-0 sm:min-w-[200px] w-full" value={newMatForm.name} onChange={e => setNewMatForm({ ...newMatForm, name: e.target.value })} />
            <input type="text" placeholder="الاسم المختصر" className="w-full md:w-32 p-2 border border-slate-300 rounded outline-none" value={newMatForm.shortName} onChange={e => setNewMatForm({ ...newMatForm, shortName: e.target.value })} />
            <UnitSelect className="w-full md:w-48" unit={newMatForm.unit} unitCode={newMatForm.unitCode} onChange={(u) => setNewMatForm({ ...newMatForm, ...u })} />
            <input type="number" placeholder="السعر (مطلوب)" className="w-full md:w-32 p-2 border border-slate-300 rounded outline-none" value={newMatForm.price} onChange={e => setNewMatForm({ ...newMatForm, price: e.target.value })} />
            <button onClick={addMaterial} className="w-full md:w-auto bg-blue-600 text-white px-6 py-2 rounded font-bold hover:bg-blue-700 flex items-center justify-center gap-2"><Plus className="w-5 h-5" /> إضافة</button>
          </div>
          {newMatForm.name.trim().length > 0 && (
            <div className="mt-4 pt-4 border-t border-slate-200 animate-in fade-in slide-in-from-top-2">
              <span className="text-sm font-bold text-purple-800 mb-3 block">اختر أقسام العمل التي تنتمي إليها هذه المادة لتسهيل البحث عنها:</span>
              <div className="flex flex-wrap gap-2">
                {worksOf.map(w => {
                  const isSelected = newMatForm.worksOfIds.includes(w.id);
                  return (
                    <button
                      key={w.id}
                      onClick={() => {
                        const newIds = isSelected ? newMatForm.worksOfIds.filter(id => id !== w.id) : [...newMatForm.worksOfIds, w.id];
                        setNewMatForm({ ...newMatForm, worksOfIds: newIds });
                      }}
                      className={`px-4 py-2 rounded-full text-xs font-bold border transition-all flex items-center gap-1.5 ${isSelected ? 'bg-purple-600 text-white border-purple-600 shadow-md' : 'bg-white text-slate-600 border-slate-300 hover:border-purple-400'}`}
                    >
                      {isSelected && <Check className="w-3.5 h-3.5" />} {w.name}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
        </div>}

        <div className="space-y-4">
          {categoriesToRender.map(category => (
            <div key={category.id} className="border border-slate-200 rounded-lg overflow-hidden bg-white shadow-sm transition-all">
              <button 
                onClick={() => toggleSection(category.id)}
                className="w-full flex items-center justify-between p-4 bg-slate-50 hover:bg-slate-100 transition-colors text-start outline-none focus:bg-slate-100"
              >
                <div className="flex items-center gap-3">
                  <Package className="w-5 h-5 text-slate-500" />
                  <span className="font-bold text-slate-800 text-lg">{category.name}</span>
                  <span className="bg-white px-3 py-1 rounded-full text-xs font-bold text-slate-600 border border-slate-200 shadow-sm">{category.materials.length} مواد</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-bold text-slate-400">{expandedSections.includes(category.id) ? 'طي' : 'عرض'}</span>
                  {expandedSections.includes(category.id) ? <ArrowUp className="w-5 h-5 text-slate-400" /> : <ArrowDown className="w-5 h-5 text-slate-400" />}
                </div>
              </button>
              {expandedSections.includes(category.id) && (
                <div className="border-t border-slate-200 animate-in fade-in slide-in-from-top-2">
                  {renderMaterialsBlock(category.materials)}
                </div>
              )}
            </div>
          ))}
          {categoriesToRender.length === 0 && (
            <div className="p-12 text-center bg-white rounded-lg border border-slate-200 shadow-sm">
              <Package className="w-12 h-12 text-slate-300 mx-auto mb-4" />
              <div className="text-lg font-bold text-slate-500">لا توجد مواد مضافة حتى الآن.</div>
            </div>
          )}
        </div>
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
