import React, { useEffect } from 'react';
import { Save, Sliders } from 'lucide-react';
import type { BackupConfig } from '../types';

interface ScheduleModalProps {
  isOpen: boolean;
  config: BackupConfig;
  onChangeConfig: (next: BackupConfig) => void;
  onSave: () => void;
  onClose: () => void;
}

export const ScheduleModal: React.FC<ScheduleModalProps> = ({
  isOpen,
  config,
  onChangeConfig,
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
      aria-label="إعدادات النسخ الاحتياطي التلقائي"
    >
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg max-h-[90dvh] flex flex-col overflow-hidden border border-slate-200">
        <div className="p-4 sm:p-5 border-b border-slate-200 bg-slate-50 flex justify-between items-center gap-3 shrink-0">
          <div className="flex items-center gap-2 font-bold text-slate-800 text-sm sm:text-base">
            <Sliders className="w-5 h-5 text-indigo-600 shrink-0" />
            <span>إعدادات النسخ الاحتياطي التلقائي (مرتان يومياً)</span>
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

        <div className="p-4 sm:p-6 space-y-5 overflow-y-auto flex-1">
          <label className="flex items-center gap-3 p-3 bg-slate-50 border border-slate-200 rounded-xl cursor-pointer hover:bg-slate-100 transition-colors">
            <input
              type="checkbox"
              className="w-5 h-5 text-indigo-600 rounded border-gray-300 focus:ring-indigo-500 shrink-0"
              checked={config.autoBackupEnabled}
              onChange={(e) => onChangeConfig({ ...config, autoBackupEnabled: e.target.checked })}
            />
            <div>
              <div className="font-bold text-slate-800 text-sm">
                تفعيل النسخ الاحتياطي التلقائي مرتين يومياً
              </div>
              <div className="text-xs text-slate-500">
                يقوم النظام تلقائياً بأخذ نسختين يومياً وتكرارها في كافة المسارات المفعلة.
              </div>
            </div>
          </label>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              موعد النسخة الأولى (الافتراضي: 12:00 ظهراً - منتصف الدوام)
            </label>
            <input
              type="time"
              className="w-full p-2.5 border border-slate-300 rounded-lg outline-none focus:border-indigo-500 font-mono font-bold text-slate-800 text-base tabular-nums"
              value={config.time1 || '12:00'}
              onChange={(e) => onChangeConfig({ ...config, time1: e.target.value })}
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              موعد النسخة الثانية (الافتراضي: 18:00 مساءً - نهاية الدوام)
            </label>
            <input
              type="time"
              className="w-full p-2.5 border border-slate-300 rounded-lg outline-none focus:border-indigo-500 font-mono font-bold text-slate-800 text-base tabular-nums"
              value={config.time2 || '18:00'}
              onChange={(e) => onChangeConfig({ ...config, time2: e.target.value })}
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1.5">
              الحد الأقصى للاحتفاظ بالنسخ التلقائية القديمة في كل مسار
            </label>
            <select
              value={config.maxBackupsToKeep || 60}
              onChange={(e) => onChangeConfig({ ...config, maxBackupsToKeep: Number(e.target.value) })}
              className="w-full p-2.5 border border-slate-300 rounded-lg outline-none focus:border-indigo-500 text-sm font-bold text-slate-700"
            >
              <option value={30}>30 نسخة (حوالي 15 يوماً)</option>
              <option value={60}>60 نسخة (حوالي 30 يوماً - شهر كامل) [موصى به]</option>
              <option value={90}>90 نسخة (حوالي 45 يوماً)</option>
              <option value={120}>120 نسخة (حوالي 60 يوماً - شهران)</option>
            </select>
            <div className="text-xs text-slate-400 mt-1">
              يقوم النظام بحذف النسخ التلقائية الأقدم تلقائياً لتوفير مساحة التخزين على القرص.
            </div>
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
            <span>حفظ التعديلات</span>
          </button>
        </div>
      </div>
    </div>
  );
};
