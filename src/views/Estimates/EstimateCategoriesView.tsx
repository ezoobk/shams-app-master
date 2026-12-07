import { useState } from 'react';
import { useAuth } from '../../context/AuthContext';
import { useEstimates } from '../../context/EstimatesContext';
import { useResponsiveViewMode } from '../../hooks/useResponsiveViewMode';
import { useProductFields } from '../../hooks/useProductFields';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';
import { PageContainer } from '../../components/ui/PageContainer';
import { PageHeader } from '../../components/ui/PageHeader';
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

  return (
    <PageContainer className="pb-20">
      <PageHeader
        title="إدارة تصنيفات المنتجات (التقديرات)"
        icon={Tags}
        actions={
          <div className="flex bg-slate-200 p-1 rounded-lg">
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`p-1.5 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-md transition-colors ${
                viewMode === 'table' ? 'bg-white shadow-sm text-blue-600' : 'text-slate-500 hover:text-slate-700'
              }`}
              title="عرض كجدول"
            >
              <List className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`p-1.5 min-h-[38px] min-w-[38px] flex items-center justify-center rounded-md transition-colors ${
                viewMode === 'cards' ? 'bg-white shadow-sm text-blue-600' : 'text-slate-500 hover:text-slate-700'
              }`}
              title="عرض كبطاقات"
            >
              <Grid className="w-4 h-4" />
            </button>
          </div>
        }
      />

      {canCreate && (
        <div className="bg-white p-4 sm:p-6 rounded-xl border border-slate-200 shadow-sm mb-6">
          <h3 className="font-bold text-slate-800 mb-4 border-b border-slate-100 pb-2">إضافة تصنيف جديد</h3>
          <div className="flex flex-col sm:flex-row gap-3 sm:gap-4">
            <input
              type="text"
              placeholder={`اسم التصنيف (${profile.categoryExample})`}
              className="flex-1 p-3 border border-slate-300 rounded outline-none focus:border-blue-500 text-start"
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && addCategory()}
            />
            <button
              onClick={addCategory}
              className="bg-blue-600 text-white px-6 py-3 min-h-[42px] rounded font-bold hover:bg-blue-700 whitespace-nowrap flex items-center justify-center gap-2"
            >
              <Plus className="w-5 h-5" /> إضافة
            </button>
          </div>
        </div>
      )}

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {viewMode === 'table' ? (
          <div className="overflow-x-auto w-full">
            <table className="w-full text-start">
              <thead className="bg-slate-50 border-b border-slate-200 text-slate-600 text-sm">
                <tr>
                  <th className="p-4 w-16 text-center">#</th>
                  <th className="p-4">اسم التصنيف</th>
                  <th className="p-4 w-32 text-center">التقديرات المرتبطة</th>
                  <th className="p-4 w-32 text-center">الإجراءات</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {estimateCategories.map((cat, idx) => {
                  const usedCount = estimates.filter((e) => e.categoryId === cat.id).length;
                  return (
                    <tr key={cat.id} className="hover:bg-slate-50">
                      <td className="p-4 text-center font-bold text-slate-400 tabular-nums">{idx + 1}</td>
                      <td className="p-4">
                        {editingId === cat.id ? (
                          <div className="flex gap-2">
                            <input
                              autoFocus
                              type="text"
                              className="flex-1 border border-blue-300 rounded px-2 py-1 outline-none font-bold text-start"
                              value={editName}
                              onChange={(e) => setEditName(e.target.value)}
                              onKeyDown={(e) => e.key === 'Enter' && saveEdit(cat.id)}
                            />
                            <button
                              onClick={() => saveEdit(cat.id)}
                              className="text-emerald-600 hover:text-emerald-800 bg-emerald-50 px-2 rounded font-bold text-sm"
                            >
                              حفظ
                            </button>
                            <button
                              onClick={() => setEditingId(null)}
                              className="text-slate-500 hover:text-slate-700 bg-slate-100 px-2 rounded font-bold text-sm"
                            >
                              إلغاء
                            </button>
                          </div>
                        ) : (
                          <span className="font-bold text-slate-700 text-lg">{cat.name}</span>
                        )}
                      </td>
                      <td className="p-4 text-center">
                        <span className="font-mono tabular-nums bg-blue-50 text-blue-600 font-bold px-3 py-1 rounded-full">
                          {usedCount}
                        </span>
                      </td>
                      <td className="p-4 text-center">
                        {editingId !== cat.id && (
                          <div className="flex justify-center gap-2">
                            {canEdit && (
                              <button
                                onClick={() => {
                                  setEditingId(cat.id);
                                  setEditName(cat.name);
                                }}
                                className="text-blue-500 hover:text-blue-700 bg-blue-50 p-2 rounded"
                                title="تعديل"
                              >
                                <Edit className="w-4 h-4" />
                              </button>
                            )}
                            {canDelete && (
                              <button
                                onClick={() => void deleteCategory(cat.id)}
                                className="text-red-500 hover:text-red-700 bg-red-50 p-2 rounded"
                                title="حذف"
                              >
                                <Trash2 className="w-4 h-4" />
                              </button>
                            )}
                            {!canEdit && !canDelete && (
                              <span className="text-xs text-slate-400">عرض فقط</span>
                            )}
                          </div>
                        )}
                      </td>
                    </tr>
                  );
                })}
                {estimateCategories.length === 0 && (
                  <tr>
                    <td colSpan={4} className="p-8 text-center text-slate-500 font-medium">
                      لا توجد تصنيفات حالياً.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="p-3 sm:p-4 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 bg-slate-50/50">
            {estimateCategories.length === 0 ? (
              <div className="col-span-full p-8 text-center text-slate-500 font-medium">
                لا توجد تصنيفات حالياً.
              </div>
            ) : (
              estimateCategories.map((cat, idx) => {
                const usedCount = estimates.filter((e) => e.categoryId === cat.id).length;
                return (
                  <div
                    key={cat.id}
                    className="bg-white p-4 rounded-xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between gap-3"
                  >
                    {editingId === cat.id ? (
                      <div className="space-y-3">
                        <input
                          autoFocus
                          type="text"
                          className="w-full border border-blue-300 rounded-lg px-3 py-2 outline-none font-bold text-start"
                          value={editName}
                          onChange={(e) => setEditName(e.target.value)}
                          onKeyDown={(e) => e.key === 'Enter' && saveEdit(cat.id)}
                        />
                        <div className="flex flex-wrap gap-2">
                          <button
                            onClick={() => saveEdit(cat.id)}
                            className="flex-1 min-h-[38px] text-emerald-700 bg-emerald-50 hover:bg-emerald-100 px-3 py-1.5 rounded-lg font-bold text-xs flex items-center justify-center gap-1"
                          >
                            <Check className="w-4 h-4" /> حفظ
                          </button>
                          <button
                            onClick={() => setEditingId(null)}
                            className="min-h-[38px] min-w-[38px] text-slate-600 bg-slate-100 hover:bg-slate-200 px-3 py-1.5 rounded-lg font-bold text-xs flex items-center justify-center gap-1"
                          >
                            <X className="w-4 h-4" /> إلغاء
                          </button>
                        </div>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-start justify-between gap-2 min-w-0">
                          <div className="min-w-0 flex-1">
                            <span className="text-[11px] font-mono tabular-nums text-slate-400 block mb-0.5">
                              #{idx + 1}
                            </span>
                            <h3 className="font-bold text-slate-800 text-base sm:text-lg break-words">
                              {cat.name}
                            </h3>
                          </div>
                          <span className="font-mono tabular-nums bg-blue-50 text-blue-600 font-bold text-xs px-2.5 py-1 rounded-full shrink-0">
                            {usedCount} تقديرات
                          </span>
                        </div>

                        <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-slate-100">
                          {canEdit && (
                            <button
                              onClick={() => {
                                setEditingId(cat.id);
                                setEditName(cat.name);
                              }}
                              className="flex-1 min-h-[38px] text-blue-600 hover:text-blue-700 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 rounded-lg font-bold text-xs flex items-center justify-center gap-1.5"
                              title="تعديل"
                            >
                              <Edit className="w-4 h-4" /> تعديل
                            </button>
                          )}
                          {canDelete && (
                            <button
                              onClick={() => void deleteCategory(cat.id)}
                              className="min-h-[38px] min-w-[38px] flex items-center justify-center text-red-500 hover:text-red-700 bg-red-50 hover:bg-red-100 rounded-lg"
                              title="حذف"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )}
                          {!canEdit && !canDelete && (
                            <span className="text-xs text-slate-400 py-1">عرض فقط</span>
                          )}
                        </div>
                      </>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    </PageContainer>
  );
};
