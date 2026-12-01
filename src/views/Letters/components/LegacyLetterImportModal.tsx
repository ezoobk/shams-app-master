import React from 'react';
import { Database, Loader2, X } from 'lucide-react';
import type { LegacyLetterFormState } from '../types';

interface LegacyLetterImportModalProps {
  isOpen: boolean;
  isSaving: boolean;
  legacyForm: LegacyLetterFormState;
  setLegacyForm: React.Dispatch<React.SetStateAction<LegacyLetterFormState>>;
  legacyAutoId: boolean;
  setLegacyAutoId: React.Dispatch<React.SetStateAction<boolean>>;
  onClose: () => void;
  onSave: () => void;
}

/** Modal dialog for registering historical/external letters into the outbound registry. */
export const LegacyLetterImportModal: React.FC<LegacyLetterImportModalProps> = ({
  isOpen,
  isSaving,
  legacyForm,
  setLegacyForm,
  legacyAutoId,
  setLegacyAutoId,
  onClose,
  onSave,
}) => {
  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[70] p-3 sm:p-4">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-md max-h-[90dvh] overflow-y-auto">
        <div className="p-4 border-b border-slate-100 flex justify-between items-center bg-slate-50">
          <h3 className="font-bold text-slate-800 flex items-center gap-2">
            <Database className="w-5 h-5 text-blue-600" />
            إدراج سجل خارجي
          </h3>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-600">
            <X className="w-5 h-5" />
          </button>
        </div>
        <div className="p-4 space-y-4">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-sm font-bold text-slate-700">الرقم الإشاري</label>
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500 font-bold">
                  {legacyAutoId ? 'تلقائي' : 'يدوي'}
                </span>
                <button
                  onClick={() => setLegacyAutoId(!legacyAutoId)}
                  className={`w-10 h-5 rounded-full relative transition-colors ${
                    legacyAutoId ? 'bg-blue-600' : 'bg-slate-300'
                  }`}
                >
                  <div
                    className={`absolute top-0.5 bottom-0.5 w-4 bg-white rounded-full transition-transform ${
                      legacyAutoId ? 'start-0.5 translate-x-0' : 'end-0.5'
                    }`}
                  />
                </button>
              </div>
            </div>
            <input
              type="text"
              className={`w-full p-2 border border-slate-300 rounded outline-none text-sm text-start tabular-nums ${
                legacyAutoId
                  ? 'bg-slate-100 text-slate-400 cursor-not-allowed'
                  : 'focus:border-blue-500'
              }`}
              value={legacyAutoId ? 'سيتم توليد الرقم تلقائياً' : legacyForm.id}
              onChange={(e) => setLegacyForm((prev) => ({ ...prev, id: e.target.value }))}
              placeholder="مثال: MSG-2023-001"
              disabled={legacyAutoId}
            />
          </div>
          <div>
            <label className="block text-sm font-bold text-slate-700 mb-1">التاريخ</label>
            <input
              type="date"
              className="w-full p-2 border border-slate-300 rounded focus:border-blue-500 outline-none text-sm tabular-nums"
              value={legacyForm.date}
              onChange={(e) => setLegacyForm((prev) => ({ ...prev, date: e.target.value }))}
            />
          </div>
          <div>
            <label className="block text-sm font-bold text-slate-700 mb-1">
              إلى السادة (الجهة / الزبون)
            </label>
            <input
              type="text"
              className="w-full p-2 border border-slate-300 rounded focus:border-blue-500 outline-none text-sm text-start"
              value={legacyForm.customerName}
              onChange={(e) => setLegacyForm((prev) => ({ ...prev, customerName: e.target.value }))}
              placeholder="اسم الجهة الموجه إليها الرسالة"
            />
          </div>
          <div>
            <label className="block text-sm font-bold text-slate-700 mb-1">الموضوع</label>
            <input
              type="text"
              className="w-full p-2 border border-slate-300 rounded focus:border-blue-500 outline-none text-sm text-start"
              value={legacyForm.subject}
              onChange={(e) => setLegacyForm((prev) => ({ ...prev, subject: e.target.value }))}
              placeholder="موضوع الرسالة"
            />
          </div>
        </div>
        <div className="p-4 border-t border-slate-100 bg-slate-50 flex justify-end gap-2">
          <button
            disabled={isSaving}
            onClick={onClose}
            className="px-4 py-2 rounded text-slate-600 hover:bg-slate-200 text-sm font-bold"
          >
            إلغاء
          </button>
          <button
            disabled={isSaving}
            onClick={onSave}
            className="px-4 py-2 rounded bg-blue-600 text-white hover:bg-blue-700 text-sm font-bold flex items-center gap-2 disabled:opacity-50"
          >
            {isSaving && <Loader2 className="w-4 h-4 animate-spin" />}
            إدراج السجل
          </button>
        </div>
      </div>
    </div>
  );
};
