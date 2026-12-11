import { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useMaterials } from '../../context/MaterialsContext';
import { useResponsiveViewMode } from '../../hooks/useResponsiveViewMode';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';
import { PageContainer } from '../../components/ui/PageContainer';
import { PageHeader } from '../../components/ui/PageHeader';
import { Layers, ListChecks, Plus, Grid, List } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Badge } from '../../components/ui/Badge';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { Field, Input } from '../../components/ui/Field';
import { WorksOfRowActions } from './components/WorksOfRowActions';
import { WorksOfCardsSection } from './components/WorksOfCardsSection';

interface WorksOfViewProps {
  selectedWorkId: string | null;
  setSelectedWorkId: (id: string | null) => void;
}

export const WorksOfView = ({ selectedWorkId, setSelectedWorkId }: WorksOfViewProps) => {
  const { worksOf, setWorksOf, masterItems, setMasterItems } = useMaterials();
  const { hasPermission } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const [viewMode, setViewMode] = useResponsiveViewMode('works_of_viewMode', 'table');
  const [wName, setWName] = useState('');
  const [itemName, setItemName] = useState('');
  const [editingWorkId, setEditingWorkId] = useState<string | null>(null);
  const [editWorkName, setEditWorkName] = useState('');
  const [editingItemId, setEditingItemId] = useState<string | null>(null);
  const [editItemName, setEditItemName] = useState('');

  const addWorkOf = () => {
    if (!hasPermission('worksOf', 'create')) { toast.error('ليس لديك صلاحية لإضافة قسم'); return; }
    if (!wName) return;
    setWorksOf([...worksOf, { id: `W${Date.now()}`, name: wName, orderIndex: worksOf.length }]);
    setWName('');
    toast.success('تم إضافة القسم بنجاح');
  };

  const addItem = () => {
    if (!hasPermission('worksOf', 'create')) { toast.error('ليس لديك صلاحية لإضافة عنصر'); return; }
    if (!itemName || !selectedWorkId) return;
    setMasterItems([...masterItems, { id: `I${Date.now()}`, worksOfId: selectedWorkId, name: itemName, orderIndex: masterItems.length }]);
    setItemName('');
    toast.success('تم إضافة البند بنجاح');
  };

  const moveWorkUp = (idx: number) => {
    if (!hasPermission('worksOf', 'edit')) return;
    if (idx === 0) return;
    const newWorks = [...worksOf];
    [newWorks[idx - 1], newWorks[idx]] = [newWorks[idx], newWorks[idx - 1]];
    setWorksOf(newWorks.map((w, i) => ({ ...w, orderIndex: i })));
  };

  const moveWorkDown = (idx: number) => {
    if (!hasPermission('worksOf', 'edit')) return;
    if (idx === worksOf.length - 1) return;
    const newWorks = [...worksOf];
    [newWorks[idx + 1], newWorks[idx]] = [newWorks[idx], newWorks[idx + 1]];
    setWorksOf(newWorks.map((w, i) => ({ ...w, orderIndex: i })));
  };

  const saveWorkEdit = (id: string) => {
    if (!hasPermission('worksOf', 'edit')) { toast.error('ليس لديك صلاحية للتعديل'); return; }
    if (!editWorkName) return;
    setWorksOf(worksOf.map((w) => (w.id === id ? { ...w, name: editWorkName } : w)));
    setEditingWorkId(null);
  };

  const sectionItems = masterItems.filter((i) => i.worksOfId === selectedWorkId);

  const moveItemUp = (idx: number) => {
    if (!hasPermission('worksOf', 'edit')) return;
    if (idx === 0) return;
    const itemsWithoutSection = masterItems.filter((i) => i.worksOfId !== selectedWorkId);
    const newSectionItems = [...sectionItems];
    [newSectionItems[idx - 1], newSectionItems[idx]] = [newSectionItems[idx], newSectionItems[idx - 1]];
    setMasterItems([...itemsWithoutSection, ...newSectionItems.map((item, i) => ({ ...item, orderIndex: i }))]);
  };

  const moveItemDown = (idx: number) => {
    if (!hasPermission('worksOf', 'edit')) return;
    if (idx === sectionItems.length - 1) return;
    const itemsWithoutSection = masterItems.filter((i) => i.worksOfId !== selectedWorkId);
    const newSectionItems = [...sectionItems];
    [newSectionItems[idx + 1], newSectionItems[idx]] = [newSectionItems[idx], newSectionItems[idx + 1]];
    setMasterItems([...itemsWithoutSection, ...newSectionItems.map((item, i) => ({ ...item, orderIndex: i }))]);
  };

  const saveItemEdit = (id: string) => {
    if (!hasPermission('worksOf', 'edit')) { toast.error('ليس لديك صلاحية للتعديل'); return; }
    if (!editItemName) return;
    setMasterItems(masterItems.map((i) => (i.id === id ? { ...i, name: editItemName } : i)));
    setEditingItemId(null);
  };

  const handleDeleteWork = async (wId: string, wLabel: string) => {
    if (!hasPermission('worksOf', 'delete')) { toast.error('ليس لديك صلاحية للحذف'); return; }
    const ok = await confirm({
      title: 'حذف قسم العمل',
      message: `هل أنت متأكد من حذف القسم "${wLabel}" وكافة بنوده؟`,
      confirmLabel: 'حذف',
      variant: 'danger',
    });
    if (!ok) return;
    setWorksOf(worksOf.filter((x) => x.id !== wId));
    setMasterItems(masterItems.filter((i) => i.worksOfId !== wId));
    if (selectedWorkId === wId) setSelectedWorkId(null);
    toast.success('تم حذف القسم');
  };

  const handleDeleteWorkItem = async (itemId: string) => {
    if (!hasPermission('worksOf', 'delete')) { toast.error('ليس لديك صلاحية للحذف'); return; }
    const ok = await confirm({
      title: 'حذف البند',
      message: 'هل أنت متأكد من الحذف؟',
      confirmLabel: 'حذف',
      variant: 'danger',
    });
    if (!ok) return;
    setMasterItems(masterItems.filter((x) => x.id !== itemId));
    toast.success('تم حذف البند');
  };

  const canCreate = hasPermission('worksOf', 'create');
  const canEdit = hasPermission('worksOf', 'edit');
  const canDelete = hasPermission('worksOf', 'delete');

  const selectedWork = worksOf.find((w) => w.id === selectedWorkId);
  const itemCountOf = (workId: string) => masterItems.filter((i) => i.worksOfId === workId).length;
  const startWorkEdit = (id: string, name: string) => {
    setEditWorkName(name);
    setEditingWorkId(id);
  };
  const startItemEdit = (id: string, name: string) => {
    setEditItemName(name);
    setEditingItemId(id);
  };

  return (
    <PageContainer>
      <PageHeader
        title="إدارة أقسام الأعمال والبنود"
        subtitle="اختر قسماً لعرض بنوده وترتيبها وتعديلها"
        icon={Layers}
        actions={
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
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5 items-start">
        <section aria-labelledby="works-sections-title" className="space-y-4 min-w-0">
          <h2 id="works-sections-title" className="text-base font-bold text-ink">
            أقسام العمل <span className="text-ink-muted font-normal tabular-nums">({worksOf.length})</span>
          </h2>
          {canCreate && (
            <Card>
              <form
                className="flex flex-col sm:flex-row gap-3 sm:items-end"
                onSubmit={(e) => {
                  e.preventDefault();
                  addWorkOf();
                }}
              >
                <Field label="اسم قسم العمل" hint="مثال: الهيكل المعدني" className="flex-1">
                  {({ id, describedBy }) => <Input id={id} aria-describedby={describedBy} type="text" value={wName} onChange={(e) => setWName(e.target.value)} />}
                </Field>
                <Button type="submit" icon={Plus} disabled={!wName} className="w-full sm:w-auto sm:mb-5">
                  إضافة قسم
                </Button>
              </form>
            </Card>
          )}
          {worksOf.length === 0 ? (
            <EmptyState icon={Layers} title="لا توجد أقسام أعمال بعد" description="أضف قسماً مثل «الهيكل المعدني» ثم أضف بنوده." />
          ) : viewMode === 'table' ? (
            <Card flush>
              <div className="overflow-x-auto w-full">
                <table className="w-full text-start text-sm">
                  <thead className="bg-surface-muted text-ink-muted border-b border-border-subtle">
                    <tr>
                      <th className="px-3 py-3 font-bold w-12 text-center">#</th>
                      <th className="px-3 py-3 font-bold">اسم القسم</th>
                      <th className="px-3 py-3 font-bold w-44 text-center">الإجراءات</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    {worksOf.map((w, idx) => {
                      const selected = selectedWorkId === w.id;
                      const editing = editingWorkId === w.id;
                      return (
                        <tr key={w.id} className={selected ? 'bg-brand-soft/60' : 'hover:bg-surface-muted/60'}>
                          <td className={`px-3 py-2.5 text-center font-mono tabular-nums border-s-4 ${selected ? 'border-s-brand-primary text-brand-ink' : 'border-s-transparent text-ink-muted'}`}>{idx + 1}</td>
                          <td className="px-3 py-2.5">
                            {editing ? (
                              <Input type="text" aria-label="اسم القسم" value={editWorkName} onChange={(e) => setEditWorkName(e.target.value)} autoFocus />
                            ) : (
                              <button
                                type="button"
                                aria-pressed={selected}
                                onClick={() => setSelectedWorkId(w.id)}
                                className="w-full flex items-center justify-between gap-2 text-start rounded-control px-1 py-1 hover:text-brand-ink focus-visible:outline-2 focus-visible:outline-brand-primary"
                              >
                                <span className="font-bold text-ink">{w.name}</span>
                                <Badge tone={selected ? 'brand' : 'neutral'} className="tabular-nums shrink-0">
                                  {itemCountOf(w.id)} بنود
                                </Badge>
                              </button>
                            )}
                          </td>
                          <td className="px-3 py-2.5">
                            <WorksOfRowActions
                              name={w.name}
                              index={idx}
                              count={worksOf.length}
                              editing={editing}
                              canEdit={canEdit}
                              canDelete={canDelete}
                              onMoveUp={() => moveWorkUp(idx)}
                              onMoveDown={() => moveWorkDown(idx)}
                              onStartEdit={() => startWorkEdit(w.id, w.name)}
                              onSaveEdit={() => saveWorkEdit(w.id)}
                              onCancelEdit={() => setEditingWorkId(null)}
                              onDelete={() => void handleDeleteWork(w.id, w.name)}
                            />
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Card>
          ) : (
            <Card flush>
              <WorksOfCardsSection
                worksOf={worksOf}
                selectedWorkId={selectedWorkId}
                editingWorkId={editingWorkId}
                editWorkName={editWorkName}
                setEditWorkName={setEditWorkName}
                canEdit={canEdit}
                canDelete={canDelete}
                itemCountOf={itemCountOf}
                onSelectWork={setSelectedWorkId}
                onSaveEdit={saveWorkEdit}
                onCancelEdit={() => setEditingWorkId(null)}
                onStartEdit={(w) => startWorkEdit(w.id, w.name)}
                onMoveUp={moveWorkUp}
                onMoveDown={moveWorkDown}
                onDelete={(id, name) => void handleDeleteWork(id, name)}
              />
            </Card>
          )}
        </section>

        <section aria-labelledby="works-items-title" className="space-y-4 min-w-0" aria-live="polite">
          <h2 id="works-items-title" className="text-base font-bold text-ink">
            {selectedWork ? (
              <>
                بنود القسم: <span className="text-brand-ink">{selectedWork.name}</span>
              </>
            ) : (
              'بنود القسم'
            )}
          </h2>
          {!selectedWork ? (
            <EmptyState icon={ListChecks} title="اختر قسماً من القائمة" description="تظهر هنا بنود القسم المختار، ويمكنك إضافتها وترتيبها." />
          ) : (
            <>
              {canCreate && (
                <Card>
                  <form
                    className="flex flex-col sm:flex-row gap-3 sm:items-end"
                    onSubmit={(e) => {
                      e.preventDefault();
                      addItem();
                    }}
                  >
                    <Field label="اسم البند" hint="مثال: تصنيع القاعدة" className="flex-1">
                      {({ id, describedBy }) => (
                        <Input id={id} aria-describedby={describedBy} type="text" value={itemName} onChange={(e) => setItemName(e.target.value)} />
                      )}
                    </Field>
                    <Button type="submit" icon={Plus} disabled={!itemName} className="w-full sm:w-auto sm:mb-5">
                      إضافة بند
                    </Button>
                  </form>
                </Card>
              )}
              {sectionItems.length === 0 ? (
                <EmptyState icon={ListChecks} title="لا توجد بنود مضافة في هذا القسم" />
              ) : viewMode === 'table' ? (
                <Card flush>
                  <div className="overflow-x-auto w-full">
                    <table className="w-full text-start text-sm">
                      <thead className="bg-surface-muted text-ink-muted border-b border-border-subtle">
                        <tr>
                          <th className="px-3 py-3 font-bold w-12 text-center">#</th>
                          <th className="px-3 py-3 font-bold">اسم البند</th>
                          <th className="px-3 py-3 font-bold w-44 text-center">الإجراءات</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border-subtle">
                        {sectionItems.map((item, idx) => (
                          <tr key={item.id} className="hover:bg-surface-muted/60">
                            <td className="px-3 py-2.5 text-center text-ink-muted font-mono tabular-nums">{idx + 1}</td>
                            <td className="px-3 py-2.5">
                              {editingItemId === item.id ? (
                                <Input type="text" aria-label="اسم البند" value={editItemName} onChange={(e) => setEditItemName(e.target.value)} autoFocus />
                              ) : (
                                <span className="font-bold text-ink">{item.name}</span>
                              )}
                            </td>
                            <td className="px-3 py-2.5">
                              <WorksOfRowActions
                                name={item.name}
                                index={idx}
                                count={sectionItems.length}
                                editing={editingItemId === item.id}
                                canEdit={canEdit}
                                canDelete={canDelete}
                                onMoveUp={() => moveItemUp(idx)}
                                onMoveDown={() => moveItemDown(idx)}
                                onStartEdit={() => startItemEdit(item.id, item.name)}
                                onSaveEdit={() => saveItemEdit(item.id)}
                                onCancelEdit={() => setEditingItemId(null)}
                                onDelete={() => void handleDeleteWorkItem(item.id)}
                              />
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </Card>
              ) : (
                <div className="grid grid-cols-1 gap-3">
                  {sectionItems.map((item, idx) => (
                    <Card as="article" key={item.id} className="flex flex-col gap-3">
                      {editingItemId === item.id ? (
                        <Input type="text" aria-label="اسم البند" value={editItemName} onChange={(e) => setEditItemName(e.target.value)} autoFocus />
                      ) : (
                        <div className="min-w-0">
                          <span className="text-xs font-mono tabular-nums text-ink-muted">#{idx + 1}</span>
                          <div className="font-bold text-ink text-base break-words">{item.name}</div>
                        </div>
                      )}
                      <div className="pt-3 border-t border-border-subtle">
                        <WorksOfRowActions
                          name={item.name}
                          index={idx}
                          count={sectionItems.length}
                          editing={editingItemId === item.id}
                          canEdit={canEdit}
                          canDelete={canDelete}
                          wideSave
                          onMoveUp={() => moveItemUp(idx)}
                          onMoveDown={() => moveItemDown(idx)}
                          onStartEdit={() => startItemEdit(item.id, item.name)}
                          onSaveEdit={() => saveItemEdit(item.id)}
                          onCancelEdit={() => setEditingItemId(null)}
                          onDelete={() => void handleDeleteWorkItem(item.id)}
                        />
                      </div>
                    </Card>
                  ))}
                </div>
              )}
            </>
          )}
        </section>
      </div>
    </PageContainer>
  );
};
