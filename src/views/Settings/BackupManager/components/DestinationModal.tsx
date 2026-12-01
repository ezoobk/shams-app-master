import React, { useEffect } from 'react';
import { Check, Folder, Save } from 'lucide-react';
import type { BackupDestination, BackupTestResult } from '../types';

interface DestinationModalProps {
  isOpen: boolean;
  editingDest: Partial<BackupDestination>;
  testingDestPath: string | null;
  destTestResult: BackupTestResult | null;
  onChangeDest: (next: Partial<BackupDestination>) => void;
  onTestDestination: (path: string) => void;
  onSave: () => void;
  onClose: () => void;
}

export const DestinationModal: React.FC<DestinationModalProps> = ({
  isOpen,
  editingDest,
  testingDestPath,
  destTestResult,
  onChangeDest,
  onTestDestination,
  onSave,
  onClose,
}) => {
  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 bg-slate-900/50 backdrop-blur-xs z-50 flex items-center justify-center p-3 sm:p-4 animate-in fade-in"
      role="dialog"
      aria-modal="true"
      aria-label="إضافة مسار حفظ إضافي للنسخ الاحتياطي"
    >
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden border border-slate-200">
        <div className="p-4 sm:p-5 border-b border-slate-200 bg-slate-50 flex justify-between items-center gap-3 shrink-0">
          <div className="flex items-center gap-2 font-bold text-slate-800 text-sm sm:text-base">
            <Folder className="w-5 h-5 text-indigo-600 shrink-0" />
            <span>إضافة مسار حفظ إضافي للنسخ الاحتياطي</span>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="min-h-[36px] min-w-[36px] text-slate-400 hover:text-slate-600 font-bold text-lg cursor-pointer rounded-lg hover:bg-slate-200/60"
            aria-label="إغلاق"
          >
            ✕
          </button>
        </div>

        <div className="p-4 sm:p-6 space-y-4 overflow-y-auto flex-1">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              اسم المسار التوضيحي <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              className="w-full p-2.5 border border-slate-300 rounded-lg outline-none focus:border-indigo-500 font-medium text-sm"
              placeholder="مثال: فلاش ديسك خارجي E:\ أو مجلد Google Drive"
              value={editingDest.name || ''}
              onChange={(e) => onChangeDest({ ...editingDest, name: e.target.value })}
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">نوع المسار</label>
            <select
              value={editingDest.type || 'local'}
              onChange={(e) =>
                onChangeDest({ ...editingDest, type: e.target.value as BackupDestination['type'] })
              }
              className="w-full p-2.5 border border-slate-300 rounded-lg outline-none focus:border-indigo-500 font-bold text-sm text-slate-700"
            >
              <option value="local">قرص محلي ثانوي (مثل D:\Backups)</option>
              <option value="gdrive_folder">مجلد Google Drive للمزامنة السحابية (G:\My Drive)</option>
              <option value="external">فلاش ميموري / هارد ديسك خارجي (USB)</option>
              <option value="network">مجلد شبكة مشترك (NAS / Shared Network Folder)</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              مسار المجلد على الجهاز <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              dir="ltr"
              className="w-full p-2.5 border border-slate-300 rounded-lg outline-none focus:border-indigo-500 font-mono text-xs text-end"
              placeholder="E:\ShamsBackups أو G:\My Drive\ShamsBackups"
              value={editingDest.path || ''}
              onChange={(e) => onChangeDest({ ...editingDest, path: e.target.value })}
            />
          </div>

          <div className="pt-2">
            <button
              type="button"
              onClick={() => onTestDestination(editingDest.path || '')}
              disabled={!editingDest.path || !!testingDestPath}
              className="min-h-[38px] text-xs font-bold text-indigo-700 bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 px-3 py-1.5 rounded-lg flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Check className="w-3.5 h-3.5 shrink-0" />
              <span>{testingDestPath ? 'جاري فحص المسار...' : 'فحص توفر المسار وصلاحية الكتابة'}</span>
            </button>

            {destTestResult && (
              <div
                className={`mt-2 p-2.5 rounded-lg text-xs font-bold ${
                  destTestResult.success
                    ? 'bg-emerald-50 text-emerald-800 border border-emerald-200'
                    : 'bg-red-50 text-red-800 border border-red-200'
                }`}
              >
                {destTestResult.text}
              </div>
            )}
          </div>
        </div>

        <div className="p-4 border-t border-slate-200 bg-slate-50 flex justify-end gap-3 shrink-0 flex-wrap">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[38px] px-4 py-2 rounded-lg text-sm font-bold text-slate-600 hover:bg-slate-200 transition-colors cursor-pointer"
          >
            إلغاء
          </button>
          <button
            type="button"
            onClick={onSave}
            className="min-h-[38px] px-6 py-2 rounded-lg text-sm font-bold bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm transition-colors flex items-center gap-1.5 cursor-pointer"
          >
            <Save className="w-4 h-4 shrink-0" />
            <span>حفظ المسار</span>
          </button>
        </div>
      </div>
    </div>
  );
};
