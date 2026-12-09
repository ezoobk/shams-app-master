import { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useEstimates } from '../../context/EstimatesContext';
import { useResponsiveViewMode } from '../../hooks/useResponsiveViewMode';
import { useProductFields } from '../../hooks/useProductFields';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';
import { PageContainer } from '../../components/ui/PageContainer';
import { PageHeader } from '../../components/ui/PageHeader';
import { Badge } from '../../components/ui/Badge';
import { Button, IconButton } from '../../components/ui/Button';
import { Card, CardHeader } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { Input } from '../../components/ui/Field';
import { Plus, Trash2, Edit, Tags, Grid, List, Check, X } from 'lucide-react';

export const EstimateCategoriesView = () => {
  const { estimates, estimateCategories, setEstimateCategories } = useEstimates();
  const { hasPermission } = useAuth();
  const { profile } = useProductFields();
  const toast = useToast();
  const confirm = useConfirm();
  const [viewMode, setViewMode] = useResponsiveViewMode('estimate_categories_viewMode', 'table');
  const [catName, setCatName] = useState('');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editName, setEditName] = useState('');

  const addCategory = () => {
    if (!hasPermission('estimateCategories', 'create')) {
      toast.error('ليس لديك صلاحية لإضافة تصنيف');
      return;
    }
    if (!catName.trim()) return;
    setEstimateCategories([...estimateCategories, { id: `cat${Date.now()}`, name: catName.trim() }]);
    setCatName('');
    toast.success('تم إضافة التصنيف بنجاح');
  };

  const saveEdit = (id: string) => {
    if (!hasPermission('estimateCategories', 'edit')) {
      toast.error('ليس لديك صلاحية للتعديل');
      return;
    }
    if (!editName.trim()) return;
    setEstimateCategories(estimateCategories.map((c) => (c.id === id ? { ...c, name: editName.trim() } : c)));
    setEditingId(null);
    setEditName('');
    toast.success('تم تحديث التصنيف');
  };

  const deleteCategory = async (id: string) => {
    if (!hasPermission('estimateCategories', 'delete')) {
      toast.error('ليس لديك صلاحية للحذف');
      return;
    }
    if (estimates.some((e) => e.categoryId === id)) {
      toast.warning(
        'لا يمكن حذف هذا التصنيف لأنه مستخدم في تقديرات سابقة. قم بتغيير تصنيف التقديرات المرتبطة به أولاً.',
      );
      return;
    }
    const ok = await confirm({
      title: 'حذف التصنيف',
      message: 'هل أنت متأكد من حذف هذا التصنيف؟',
      confirmLabel: 'حذف',
      variant: 'danger',
    });
    if (!ok) return;
    setEstimateCategories(estimateCategories.filter((c) => c.id !== id));
    toast.success('تم حذف التصنيف');
  };

  const canCreate = hasPermission('estimateCategories', 'create');
  const canEdit = hasPermission('estimateCategories', 'edit');
  const canDelete = hasPermission('estimateCategories', 'delete');

  const startEdit = (id: string, name: string) => {
    setEditingId(id);
    setEditName(name);
  };

  const editForm = (id: string, stacked: boolean) => (
    <div className={stacked ? 'space-y-2' : 'flex flex-wrap gap-2'}>
      <Input
        autoFocus
        type="text"
        aria-label="اسم التصنيف"
        className={stacked ? 'font-semibold' : 'flex-1 min-w-40 font-semibold'}
        value={editName}
        onChange={(e) => setEditName(e.target.value)}
        onKeyDown={(e) => e.key === 'Enter' && saveEdit(id)}
      />
      <div className="flex gap-2">
        <Button size="sm" icon={Check} onClick={() => saveEdit(id)} className={stacked ? 'flex-1' : ''}>
          حفظ
        </Button>
        <Button size="sm" variant="secondary" icon={X} onClick={() => setEditingId(null)}>
          إلغاء
        </Button>
      </div>
    </div>
  );

  const actions = (id: string, name: string, withLabel: boolean) =>
    !canEdit && !canDelete ? (
      <span className="text-xs text-ink-muted">عرض فقط</span>
    ) : (
      <>
        {canEdit &&
          (withLabel ? (
            <Button variant="soft" size="sm" icon={Edit} onClick={() => startEdit(id, name)} className="flex-1">
              تعديل
            </Button>
          ) : (
            <IconButton icon={Edit} label={`تعديل ${name}`} onClick={() => startEdit(id, name)} />
          ))}
        {canDelete && (
          <IconButton
            icon={Trash2}
            label={`حذف ${name}`}
            onClick={() => void deleteCategory(id)}
            className="hover:text-danger-ink hover:bg-danger-soft"
          />
        )}
      </>
    );

  return (
    <PageContainer className="pb-20 space-y-5">
      <PageHeader
        title="إدارة تصنيفات المنتجات (التقديرات)"
        icon={Tags}
        actions={
          <div
            className="inline-flex items-center rounded-control bg-surface-muted p-0.5"
            role="group"
            aria-label="وضع العرض"
          >
            {(
              [
                { mode: 'table', label: 'عرض كجدول', icon: List },
                { mode: 'cards', label: 'عرض كبطاقات', icon: Grid },
              ] as const
            ).map(({ mode, label, icon: Icon }) => (
              <button
                key={mode}
                type="button"
                onClick={() => setViewMode(mode)}
                aria-pressed={viewMode === mode}
                aria-label={label}
                title={label}
                className={`h-9 w-9 inline-flex items-center justify-center rounded-control transition-colors ${
                  viewMode === mode ? 'bg-surface-card text-brand-ink shadow-card' : 'text-ink-muted hover:text-ink'
                }`}
              >
                <Icon className="w-4 h-4" aria-hidden="true" />
              </button>
            ))}
          </div>
        }
      />

      {canCreate && (
        <Card>
          <CardHeader title="إضافة تصنيف جديد" icon={Plus} />
          <div className="flex flex-col sm:flex-row gap-2">
            <Input
              type="text"
              aria-label="اسم التصنيف الجديد"
              placeholder={`اسم التصنيف (${profile.categoryExample})`}
              className="flex-1"
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && addCategory()}
            />
            <Button icon={Plus} onClick={addCategory}>
              إضافة
            </Button>
          </div>
        </Card>
      )}

      {estimateCategories.length === 0 ? (
        <Card>
          <EmptyState icon={Tags} title="لا توجد تصنيفات حالياً." />
        </Card>
      ) : viewMode === 'table' ? (
        <Card flush className="relative overflow-x-auto">
          <table className="w-full text-start text-sm">
            <thead className="bg-surface-muted border-b border-border-subtle text-ink-muted text-xs">
              <tr>
                <th scope="col" className="p-3 w-14 text-center font-medium">
                  #
                </th>
                <th scope="col" className="p-3 text-start font-medium">
                  اسم التصنيف
                </th>
                <th scope="col" className="p-3 w-36 text-center font-medium">
                  التقديرات المرتبطة
                </th>
                <th scope="col" className="p-3 w-32 text-center font-medium">
                  الإجراءات
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {estimateCategories.map((cat, idx) => {
                const usedCount = estimates.filter((e) => e.categoryId === cat.id).length;
                return (
                  <tr key={cat.id} className="hover:bg-surface-muted/60">
                    <td className="p-3 text-center text-ink-muted tabular-nums">{idx + 1}</td>
                    <td className="p-3">
                      {editingId === cat.id ? (
                        editForm(cat.id, false)
                      ) : (
                        <span className="font-semibold text-ink">{cat.name}</span>
                      )}
                    </td>
                    <td className="p-3 text-center">
                      <Badge tone={usedCount > 0 ? 'brand' : 'neutral'}>
                        <span className="tabular-nums">{usedCount}</span>
                      </Badge>
                    </td>
                    <td className="p-3">
                      {editingId !== cat.id && (
                        <div className="flex justify-center gap-1">{actions(cat.id, cat.name, false)}</div>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </Card>
      ) : (
        <ul className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {estimateCategories.map((cat, idx) => {
            const usedCount = estimates.filter((e) => e.categoryId === cat.id).length;
            return (
              <li key={cat.id}>
                <Card className="h-full flex flex-col justify-between gap-3">
                  {editingId === cat.id ? (
                    editForm(cat.id, true)
                  ) : (
                    <>
                      <div className="flex items-start justify-between gap-2 min-w-0">
                        <div className="min-w-0 flex-1">
                          <span className="text-xs text-ink-muted tabular-nums block mb-0.5">#{idx + 1}</span>
                          <h3 className="font-bold text-ink text-base break-words">{cat.name}</h3>
                        </div>
                        <Badge tone={usedCount > 0 ? 'brand' : 'neutral'}>
                          <span className="tabular-nums">{usedCount}</span> تقديرات
                        </Badge>
                      </div>
                      <div className="flex flex-wrap justify-end gap-2 pt-3 border-t border-border-subtle">
                        {actions(cat.id, cat.name, true)}
                      </div>
                    </>
                  )}
                </Card>
              </li>
            );
          })}
        </ul>
      )}
    </PageContainer>
  );
};
