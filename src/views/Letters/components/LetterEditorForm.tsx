import React from 'react';
import { Loader2, Plus, Save, X } from 'lucide-react';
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
  return (
    <div className="max-w-5xl mx-auto bg-white p-6 rounded-xl border border-slate-200 shadow-sm">
      <div className="flex justify-between items-center border-b pb-4 mb-6">
        <h2 className="text-2xl font-bold text-slate-800 tabular-nums">
          {editingLetterId ? `تعديل رسالة (${editingLetterId})` : 'إنشاء رسالة / مخاطبة / عرض سعر'}
        </h2>
        <button onClick={onReset} className="text-slate-500 hover:text-slate-800">
          <X className="w-6 h-6" />
        </button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
        <div className="z-50 relative">
          <label className="block text-sm font-bold text-slate-700 mb-2">
            إلى السادة (الزبون / الجهة) *
          </label>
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
        <div>
          <label className="block text-sm font-bold text-slate-700 mb-2">
            الموضوع (عنوان الرسالة) *
          </label>
          <input
            type="text"
            className="w-full p-2.5 border border-slate-300 rounded-lg outline-none focus:border-blue-500 font-bold text-start"
            placeholder="مثال: عرض سعر لتصنيع كرفان..."
            value={letterForm.subject}
            onChange={(e) => setLetterForm((prev) => ({ ...prev, subject: e.target.value }))}
          />
        </div>

        <LetterSenderCard
          letterForm={letterForm}
          setLetterForm={setLetterForm}
          users={users}
        />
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
            onClick={() => setShowAddMenu(!showAddMenu)}
            onFocus={() => setShowAddMenu(true)}
            className="add-main bg-slate-800 text-white w-12 h-12 rounded-full flex items-center justify-center shadow-lg hover:scale-105 transition-transform outline-none focus:ring-4 focus:ring-blue-500/50"
          >
            <Plus className="w-6 h-6" />
          </button>

          {showAddMenu && (
            <div className="absolute top-1/2 -translate-y-1/2 start-full ms-2 bg-white border border-slate-200 shadow-xl rounded-xl p-2 flex flex-col gap-1 w-48 z-50 animate-in fade-in zoom-in-95">
              <button
                onClick={() => {
                  onAddBlock('header');
                  setShowAddMenu(false);
                }}
                className="add-opt text-start px-4 py-2 hover:bg-slate-50 focus:bg-slate-100 rounded font-bold text-slate-700 outline-none"
              >
                عنوان رئيسي (Heading)
              </button>
              <button
                onClick={() => {
                  onAddBlock('text');
                  setShowAddMenu(false);
                }}
                className="add-opt text-start px-4 py-2 hover:bg-slate-50 focus:bg-slate-100 rounded font-bold text-slate-700 outline-none"
              >
                نص عادي (Paragraph)
              </button>
              <button
                onClick={() => {
                  onAddBlock('list');
                  setShowAddMenu(false);
                }}
                className="add-opt text-start px-4 py-2 hover:bg-slate-50 focus:bg-slate-100 rounded font-bold text-slate-700 outline-none"
              >
                قائمة نقطية (Bullets)
              </button>
              <button
                onClick={() => {
                  onAddBlock('table');
                  setShowAddMenu(false);
                }}
                className="add-opt text-start px-4 py-2 hover:bg-slate-50 focus:bg-slate-100 rounded font-bold text-slate-700 outline-none"
              >
                جدول بيانات (Table)
              </button>
            </div>
          )}
        </div>
      </div>

      <div className="flex justify-end gap-4">
        <button
          disabled={isSaving}
          onClick={onReset}
          className="px-6 py-2 rounded-lg font-bold text-slate-600 hover:bg-slate-200 disabled:opacity-50"
        >
          إلغاء
        </button>
        {editingLetterId ? (
          <>
            {canCreate && (
              <button
                disabled={isSaving}
                onClick={onSaveAsNew}
                className="bg-emerald-600 text-white px-8 py-2 rounded-lg font-bold hover:bg-emerald-700 flex items-center gap-2 disabled:opacity-50"
              >
                {isSaving ? <Loader2 className="w-5 h-5 animate-spin" /> : <Plus className="w-5 h-5" />}
                حفظ كجديد
              </button>
            )}
            {canEdit && (
              <button
                disabled={isSaving}
                onClick={onSave}
                className="bg-blue-600 text-white px-8 py-2 rounded-lg font-bold hover:bg-blue-700 flex items-center gap-2 disabled:opacity-50"
              >
                {isSaving ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
                حفظ التعديلات
              </button>
            )}
          </>
        ) : (
          canCreate && (
            <button
              disabled={isSaving}
              onClick={onSave}
              className="bg-blue-600 text-white px-8 py-2 rounded-lg font-bold hover:bg-blue-700 flex items-center gap-2 disabled:opacity-50"
            >
              {isSaving ? <Loader2 className="w-5 h-5 animate-spin" /> : <Save className="w-5 h-5" />}
              حفظ ومعاينة الطباعة
            </button>
          )
        )}
      </div>
    </div>
  );
};
