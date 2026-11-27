import React from 'react';
import { Plus, Save } from 'lucide-react';

export interface CloseEstimatePromptModalProps {
  isWorkOrderContext: boolean;
  onSaveAndClose: (asNew: boolean) => void;
  onDiscardAndClose: () => void;
  onCancel: () => void;
}

export const CloseEstimatePromptModal: React.FC<CloseEstimatePromptModalProps> = ({
  isWorkOrderContext,
  onSaveAndClose,
  onDiscardAndClose,
  onCancel,
}) => {
  return (
    <div className="fixed inset-0 bg-black/60 z-[70] flex items-center justify-center p-4">
      <div className="bg-white rounded-xl shadow-2xl w-full max-w-md flex flex-col">
        <div className="p-6 border-b border-slate-200">
          <h2 className="text-xl font-bold text-slate-800">
            {isWorkOrderContext ? 'إغلاق مواد أمر التصنيع' : 'إغلاق التقدير'}
          </h2>
          <p className="text-sm text-slate-500 mt-2">
            {isWorkOrderContext
              ? 'لديك تعديلات على مواد أمر التصنيع، ماذا تريد أن تفعل قبل الإغلاق؟'
              : 'لديك تقدير مفتوح، ماذا تريد أن تفعل قبل الإغلاق؟'}
          </p>
        </div>
        <div className="p-6 flex flex-col gap-3 bg-slate-50 rounded-b-xl">
          <button
            onClick={() => onSaveAndClose(false)}
            className="w-full bg-blue-600 text-white py-3 rounded-lg font-bold hover:bg-blue-700 shadow flex items-center justify-center gap-2"
          >
            <Save className="w-5 h-5" />{' '}
            {isWorkOrderContext ? 'حفظ التعديلات والإغلاق' : 'حفظ التقدير والإغلاق'}
          </button>
          {!isWorkOrderContext && (
            <button
              onClick={() => onSaveAndClose(true)}
              className="w-full bg-emerald-600 text-white py-3 rounded-lg font-bold hover:bg-emerald-700 shadow flex items-center justify-center gap-2"
            >
              <Plus className="w-5 h-5" /> حفظ كجديد والإغلاق
            </button>
          )}
          <button
            onClick={onDiscardAndClose}
            className="w-full bg-red-100 text-red-600 py-3 rounded-lg font-bold hover:bg-red-200"
          >
            إغلاق دون حفظ التغييرات
          </button>
          <button
            onClick={onCancel}
            className="w-full bg-slate-200 text-slate-700 py-3 rounded-lg font-bold hover:bg-slate-300 mt-2"
          >
            {isWorkOrderContext ? 'إلغاء والعودة للمواد' : 'إلغاء والعودة للتقدير'}
          </button>
        </div>
      </div>
    </div>
  );
};
