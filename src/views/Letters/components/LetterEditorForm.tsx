import React from 'react';
import { Plus, Save, X } from 'lucide-react';
import { Button, IconButton } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { Field, Input } from '../../../components/ui/Field';
import type { User } from '../../../context/AuthContext';
import { CustomerSelect } from '../../../components/ui/CustomerSelect';
import type { Customer, LetterBlock, LetterBlockContent } from '../../../types';
import type { LetterFormState } from '../types';
import { LetterBlockRenderer } from './LetterBlockRenderer';
import { LetterSenderCard } from './LetterSenderCard';

interface LetterEditorFormProps {
  letterForm: LetterFormState;
  setLetterForm: React.Dispatch<React.SetStateAction<LetterFormState>>;
  editingLetterId: string | null;
  isSaving: boolean;
  customers: Customer[];
  users: User[];
  canCreate: boolean;
  canEdit: boolean;
  showAddMenu: boolean;
  setShowAddMenu: React.Dispatch<React.SetStateAction<boolean>>;
  addMenuRef: React.RefObject<HTMLDivElement | null>;
  onAddMenuKeyDown: (e: React.KeyboardEvent<HTMLDivElement>) => void;
  onAddBlock: (type: LetterBlock['type']) => void;
  onUpdateBlock: (id: string, content: LetterBlockContent) => void;
  onRemoveBlock: (id: string) => void;
  onMoveBlock: (index: number, dir: 'up' | 'down') => void;
  onReset: () => void;
  onSave: () => void;
  onSaveAsNew: () => void;
}

/** Full block-based letter editor supporting recipient, signatory, structured blocks, and save actions. */
export const LetterEditorForm: React.FC<LetterEditorFormProps> = ({
  letterForm,
  setLetterForm,
  editingLetterId,
  isSaving,
  customers,
  users,
  canCreate,
  canEdit,
  showAddMenu,
  setShowAddMenu,
  addMenuRef,
  onAddMenuKeyDown,
  onAddBlock,
  onUpdateBlock,
  onRemoveBlock,
  onMoveBlock,
  onReset,
  onSave,
  onSaveAsNew,
}) => {
  const addOptions: Array<{ type: LetterBlock['type']; label: string }> = [
    { type: 'header', label: 'عنوان رئيسي (Heading)' },
    { type: 'text', label: 'نص عادي (Paragraph)' },
    { type: 'list', label: 'قائمة نقطية (Bullets)' },
    { type: 'table', label: 'جدول بيانات (Table)' },
  ];

  return (
    <Card className="max-w-5xl mx-auto">
      <div className="flex justify-between items-center gap-3 border-b border-border-subtle pb-4 mb-6">
        <h2 className="text-xl sm:text-2xl font-bold text-ink">
          {editingLetterId ? (
            <>
              تعديل رسالة (<bdi>{editingLetterId}</bdi>)
            </>
          ) : (
            'إنشاء رسالة / مخاطبة / عرض سعر'
          )}
        </h2>
        <IconButton icon={X} label="إغلاق المحرر" variant="ghost" onClick={onReset} />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
        <div className="z-50 relative flex flex-col gap-1.5">
          <span className="text-sm font-medium text-ink">
            إلى السادة (الزبون / الجهة) <span className="text-danger-ink">*</span>
          </span>
          <CustomerSelect
            value={letterForm.customerId}
            onChange={(v) => {
              const cust = customers.find((c) => c.id === v);
              setLetterForm((prev) => ({
                ...prev,
                customerId: v,
                customerName: cust ? cust.name : prev.customerName,
              }));
            }}
          />
        </div>
        <Field label="الموضوع (عنوان الرسالة)" required>
          {({ id }) => (
            <Input
              id={id}
              type="text"
              className="font-bold"
              placeholder="مثال: عرض سعر لتصنيع كرفان..."
              value={letterForm.subject}
              onChange={(e) => setLetterForm((prev) => ({ ...prev, subject: e.target.value }))}
            />
          )}
        </Field>

        <LetterSenderCard letterForm={letterForm} setLetterForm={setLetterForm} users={users} />
      </div>

      <LetterBlockRenderer
        blocks={letterForm.blocks}
        onUpdateBlock={onUpdateBlock}
        onRemoveBlock={onRemoveBlock}
        onMoveBlock={onMoveBlock}
      />

      <div className="flex items-center justify-center mb-10">
        <div className="relative" ref={addMenuRef} onKeyDown={onAddMenuKeyDown}>
          <button
            type="button"
            aria-label="إضافة قسم للرسالة"
            aria-haspopup="menu"
            aria-expanded={showAddMenu}
            onClick={() => setShowAddMenu(!showAddMenu)}
            onFocus={(e) => {
              // Open on keyboard focus only; a mouse click would open it here and then toggle it shut.
              if (e.currentTarget.matches(':focus-visible')) setShowAddMenu(true);
            }}
            className="add-main bg-brand-primary text-white w-12 h-12 rounded-full flex items-center justify-center shadow-card hover:scale-105 transition-transform outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
          >
            <Plus className="w-6 h-6" aria-hidden="true" />
          </button>

          {showAddMenu && (
            <div
              role="menu"
              className="absolute top-1/2 -translate-y-1/2 start-full ms-2 bg-surface-card border border-border-subtle shadow-overlay rounded-card p-2 flex flex-col gap-1 w-52 z-50 animate-in fade-in zoom-in-95"
            >
              {addOptions.map((opt) => (
                <button
                  key={opt.type}
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    onAddBlock(opt.type);
                    setShowAddMenu(false);
                  }}
                  className="add-opt text-start px-3 py-2 hover:bg-surface-muted focus:bg-surface-muted rounded-control font-medium text-ink outline-none"
                >
                  {opt.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" disabled={isSaving} onClick={onReset}>
          إلغاء
        </Button>
        {editingLetterId ? (
          <>
            {canCreate && (
              <Button variant="soft" icon={Plus} loading={isSaving} onClick={onSaveAsNew}>
                حفظ كجديد
              </Button>
            )}
            {canEdit && (
              <Button icon={Save} loading={isSaving} onClick={onSave}>
                حفظ التعديلات
              </Button>
            )}
          </>
        ) : (
          canCreate && (
            <Button icon={Save} loading={isSaving} onClick={onSave}>
              حفظ ومعاينة الطباعة
            </Button>
          )
        )}
      </div>
    </Card>
  );
};
