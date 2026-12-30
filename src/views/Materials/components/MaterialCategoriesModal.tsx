import { useState } from 'react';
import { Check, Edit, Plus, Trash2, X } from 'lucide-react';
import { Modal } from '../../../components/ui/Modal';
import { Button, IconButton } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Field';
import { useConfirm } from '../../../context/ConfirmContext';
import { useToast } from '../../../context/ToastContext';
import type { CollectionSetter } from '../../../hooks/useDatabaseCollection';
import type { MasterMaterial, MaterialCategory } from '../../../types';

interface MaterialCategoriesModalProps {
  categories: MaterialCategory[];
  setCategories: CollectionSetter<MaterialCategory>;
  materials: MasterMaterial[];
  canCreate: boolean;
  canEdit: boolean;
  canDelete: boolean;
  onClose: () => void;
}

const clean = (name: string) => name.replace(/\s+/g, ' ').trim();

/** Adds, renames and deletes the categories materials are arranged in. */
export function MaterialCategoriesModal({ categories, setCategories, materials, canCreate, canEdit, canDelete, onClose }: MaterialCategoriesModalProps) {
  const toast = useToast();
  const confirm = useConfirm();
  const [newName, setNewName] = useState('');
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const save = async (next: (prev: MaterialCategory[]) => MaterialCategory[]): Promise<boolean> => {
    setSaving(true);
    const res = await setCategories(next, { optimistic: false });
    setSaving(false);
    if (!res.success) toast.error(res.error || 'تعذّر حفظ التصنيف');
    return res.success;
  };

  const isTaken = (name: string, exceptId?: string) => {
    const taken = categories.some((c) => c.id !== exceptId && clean(c.name) === name);
    if (taken) toast.error(`التصنيف «${name}» موجود.`);
    return taken;
  };

  const add = async () => {
    const name = clean(newName);
    if (!name || saving || isTaken(name)) return;
    const orderIndex = Math.max(0, ...categories.map((c) => c.orderIndex ?? 0)) + 1;
    if (await save((prev) => [...prev, { id: `MC${Date.now()}`, name, orderIndex }])) setNewName('');
  };

  const rename = async () => {
    const name = clean(editing?.name ?? '');
    if (!editing || !name || saving || isTaken(name, editing.id)) return;
    if (await save((prev) => prev.map((c) => (c.id === editing.id ? { ...c, name } : c)))) setEditing(null);
  };

  const remove = async (category: MaterialCategory, used: number) => {
    const ok = await confirm({
      title: 'حذف التصنيف',
      message: used > 0 ? `في «${category.name}» ${used} مادة. ستبقى المواد بدون تصنيف. هل تريد الحذف؟` : `هل تريد حذف التصنيف «${category.name}»؟`,
      confirmLabel: 'حذف',
      variant: 'danger',
    });
    if (ok) await save((prev) => prev.filter((c) => c.id !== category.id));
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title="تصنيفات المواد"
      description="نوع المادة، مثل: حديد، دهانات، إكسسوارات. وهي غير أقسام العمل المستعملة في التقديرات."
      footer={
        <Button variant="secondary" onClick={onClose}>
          إغلاق
        </Button>
      }
    >
      <div className="space-y-3">
        {canCreate && (
          <form
            className="flex gap-2"
            onSubmit={(e) => {
              e.preventDefault();
              void add();
            }}
          >
            <Input data-autofocus className="flex-1 min-w-0" aria-label="اسم التصنيف الجديد" placeholder="تصنيف جديد" value={newName} onChange={(e) => setNewName(e.target.value)} />
            <Button type="submit" icon={Plus} disabled={!clean(newName) || saving}>
              إضافة
            </Button>
          </form>
        )}
        <ul className="divide-y divide-border-subtle border border-border-subtle rounded-control">
          {categories.map((c) => {
            const used = materials.filter((m) => m.categoryId === c.id).length;
            return (
              <li key={c.id} className="flex items-center gap-2 px-3 py-2">
                {editing?.id === c.id ? (
                  <form
                    className="flex flex-1 gap-1"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void rename();
                    }}
                  >
                    <Input autoFocus className="flex-1 min-w-0" aria-label="اسم التصنيف" value={editing.name} onChange={(e) => setEditing({ id: c.id, name: e.target.value })} />
                    <IconButton type="submit" icon={Check} size="sm" variant="primary" label="حفظ الاسم" />
                    <IconButton icon={X} size="sm" variant="secondary" label="إلغاء" onClick={() => setEditing(null)} />
                  </form>
                ) : (
                  <>
                    <span className="flex-1 min-w-0 font-bold text-ink text-sm break-words">{c.name}</span>
                    <span className="text-xs text-ink-muted tabular-nums">{used} مادة</span>
                    {canEdit && <IconButton icon={Edit} size="sm" label={`تعديل اسم ${c.name}`} onClick={() => setEditing({ id: c.id, name: c.name })} />}
                    {canDelete && (
                      <IconButton icon={Trash2} size="sm" label={`حذف ${c.name}`} className="text-danger-ink" onClick={() => void remove(c, used)} />
                    )}
                  </>
                )}
              </li>
            );
          })}
          {categories.length === 0 && <li className="p-4 text-center text-sm text-ink-muted">لا توجد تصنيفات بعد.</li>}
        </ul>
      </div>
    </Modal>
  );
}
