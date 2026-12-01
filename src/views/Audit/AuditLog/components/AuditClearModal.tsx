import React from 'react';
import { AlertCircle, Trash2, X } from 'lucide-react';

export interface AuditClearModalProps {
  clearOption: '30' | '90' | 'all';
  clearConfirmText: string;
  onChangeOption: (option: '30' | '90' | 'all') => void;
  onChangeConfirmText: (val: string) => void;
  onConfirm: () => void;
  onClose: () => void;
}

export const AuditClearModal: React.FC<AuditClearModalProps> = ({
  clearOption,
  clearConfirmText,
  onChangeOption,
  onChangeConfirmText,
  onConfirm,
  onClose,
}) => {
  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-xs z-50 flex items-center justify-center p-3 sm:p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md max-h-[90dvh] overflow-y-auto border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
        <div className="p-5 bg-red-600 text-white flex justify-between items-center">
          <div className="flex items-center gap-2">
            <Trash2 className="w-5 h-5 text-white" />
            <h3 className="font-bold text-base">تنظيف سجل الحركات</h3>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg hover:bg-red-700 text-red-200 hover:text-white transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4">
          <p className="text-sm text-slate-600 leading-relaxed font-medium">
            تتيح هذه العملية لمسؤول النظام تفريغ السجلات القديمة للحفاظ على كفاءة وسرعة قاعدة البيانات. حدد الخيار المطلوب:
          </p>

          <div className="space-y-2.5">
            <label className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer text-sm font-bold text-slate-700">
              <input
                type="radio"
                name="clear_option"
                checked={clearOption === '30'}
                onChange={() => onChangeOption('30')}
                className="w-4 h-4 text-red-600 accent-red-600"
              />
              <span>مسح السجلات الأقدم من 30 يوماً</span>
            </label>

            <label className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 hover:bg-slate-50 cursor-pointer text-sm font-bold text-slate-700">
              <input
                type="radio"
                name="clear_option"
                checked={clearOption === '90'}
                onChange={() => onChangeOption('90')}
                className="w-4 h-4 text-red-600 accent-red-600"
              />
              <span>مسح السجلات الأقدم من 90 يوماً</span>
            </label>

            <label className="flex items-center gap-3 p-3 rounded-xl border border-red-200 bg-red-50/50 hover:bg-red-50 cursor-pointer text-sm font-bold text-red-700">
              <input
                type="radio"
                name="clear_option"
                checked={clearOption === 'all'}
                onChange={() => onChangeOption('all')}
                className="w-4 h-4 text-red-600 accent-red-600"
              />
              <span>مسح كافة السجلات بالكامل (تصفير)</span>
            </label>
          </div>

          {clearOption === 'all' && (
            <div className="bg-red-50 p-4 rounded-xl border border-red-200 text-xs text-red-700 space-y-2">
              <div className="font-bold flex items-center gap-1.5">
                <AlertCircle className="w-4 h-4" /> تحذير: هذا الإجراء لا يمكن التراجع عنه!
              </div>
              <p>
                لتأكيد مسح كافة السجلات، يرجى كتابة كلمة <strong>تأكيد</strong> في الحقل أدناه:
              </p>
              <input
                type="text"
                value={clearConfirmText}
                onChange={(e) => onChangeConfirmText(e.target.value)}
                placeholder="اكتب: تأكيد"
                className="w-full p-2 bg-white border border-red-300 rounded-lg text-red-700 font-bold outline-none text-center"
              />
            </div>
          )}
        </div>

        <div className="p-4 bg-slate-50 border-t border-slate-200 flex justify-end gap-3">
          <button
            onClick={onClose}
            className="px-4 py-2 rounded-xl text-slate-600 hover:bg-slate-200 font-bold text-xs transition-colors"
          >
            إلغاء
          </button>
          <button
            onClick={onConfirm}
            className="px-6 py-2 rounded-xl bg-red-600 hover:bg-red-700 text-white font-bold text-xs shadow-md transition-colors"
          >
            تنفيذ المسح
          </button>
        </div>
      </div>
    </div>
  );
};
