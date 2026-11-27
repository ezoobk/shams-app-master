import React from 'react';
import { Printer, X, Image as ImageIcon, FileText } from 'lucide-react';
import type { WorkOrderPrintPromptData } from '../types';

interface WorkOrderPrintPromptModalProps {
  promptData: WorkOrderPrintPromptData | null;
  onClose: () => void;
  onPrintWithAttachments: () => void;
  onPrintWithoutAttachments: () => void;
}

export const WorkOrderPrintPromptModal: React.FC<WorkOrderPrintPromptModalProps> = ({
  promptData,
  onClose,
  onPrintWithAttachments,
  onPrintWithoutAttachments,
}) => {
  if (!promptData) return null;

  return (
    <div className="fixed inset-0 bg-slate-900/60 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md overflow-hidden border border-slate-200 animate-in fade-in zoom-in-95 duration-150">
        <div className="p-4 bg-slate-50 border-b border-slate-200 flex justify-between items-center">
          <div className="flex items-center gap-2">
            <Printer className="w-5 h-5 text-blue-600" />
            <h3 className="font-bold text-slate-800 text-base">خيارات طباعة أمر التصنيع</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1 hover:bg-slate-200 rounded-lg text-slate-400 hover:text-slate-600 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 text-start space-y-4">
          <div className="flex items-start gap-3 bg-blue-50/70 p-3.5 rounded-xl border border-blue-100">
            <ImageIcon className="w-5 h-5 text-blue-600 shrink-0 mt-0.5" />
            <div className="text-sm text-slate-700 leading-relaxed">
              يحتوي أمر التصنيع{' '}
              <span className="font-mono font-bold text-blue-700">({promptData.wo.id})</span> على{' '}
              <span className="font-bold text-slate-900">{promptData.attachments.length}</span>{' '}
              {promptData.attachments.length === 1 ? 'صورة مرفقة' : 'صور مرفقة'}.
              <p className="mt-1.5 text-slate-500 text-xs font-medium">
                هل ترغب في طباعة الصور والمرفقات مع أمر التصنيع أو طباعة أمر التصنيع فقط؟
              </p>
            </div>
          </div>

          <div className="space-y-2.5 pt-1">
            <button
              type="button"
              onClick={onPrintWithAttachments}
              className="w-full p-3.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-bold flex items-center justify-between text-sm shadow-md transition-all group"
            >
              <span className="flex items-center gap-2">
                <ImageIcon className="w-4 h-4 text-blue-200 group-hover:scale-110 transition-transform" />
                طباعة أمر التصنيع مع الصور المرفقة
              </span>
              <span className="text-xs bg-blue-700/80 px-2 py-0.5 rounded-full font-mono font-bold">
                +{promptData.attachments.length} صور
              </span>
            </button>

            <button
              type="button"
              onClick={onPrintWithoutAttachments}
              className="w-full p-3.5 rounded-xl bg-white hover:bg-slate-50 text-slate-700 font-bold border border-slate-300 flex items-center justify-between text-sm transition-colors"
            >
              <span className="flex items-center gap-2">
                <FileText className="w-4 h-4 text-slate-500" />
                طباعة أمر التصنيع فقط (بدون صور)
              </span>
              <span className="text-xs text-slate-400">بيانات التصنيع والمواد فقط</span>
            </button>
          </div>
        </div>

        <div className="p-3 bg-slate-50 border-t border-slate-200 flex justify-end">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2 rounded-lg text-sm font-bold text-slate-600 hover:bg-slate-200 transition-colors"
          >
            إلغاء
          </button>
        </div>
      </div>
    </div>
  );
};
