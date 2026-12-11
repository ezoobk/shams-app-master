import React from 'react';
import { ChevronLeft, ChevronRight, Download, FileText, RefreshCw, X } from 'lucide-react';
import { downloadStorageAsset, isImageAttachment, resolveStorageAssetUrl } from '../../../api/storageApi';
import type { AttachmentItem, Estimate } from '../../../types';

interface EstimateAttachmentsModalProps {
  estimate: Estimate | null;
  activeIndex: number;
  setActiveIndex: React.Dispatch<React.SetStateAction<number>>;
  isLoading: boolean;
  onClose: () => void;
}

/** Lightbox gallery viewer for previewing and downloading estimate image/file attachments. */
export const EstimateAttachmentsModal: React.FC<EstimateAttachmentsModalProps> = ({
  estimate,
  activeIndex,
  setActiveIndex,
  isLoading,
  onClose,
}) => {
  if (!estimate) return null;

  const list = estimate.attachments || [];
  const currentItem = list[activeIndex] || list[0];
  const isImage = isImageAttachment(currentItem);
  const total = list.length;

  const handlePrev = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setActiveIndex((prev) => (prev > 0 ? prev - 1 : total - 1));
  };

  const handleNext = (e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setActiveIndex((prev) => (prev < total - 1 ? prev + 1 : 0));
  };

  return (
    <div
      className="fixed inset-0 bg-slate-950/85 backdrop-blur-md z-50 flex flex-col justify-between p-3 md:p-6 select-none overflow-y-auto"
      onClick={onClose}
    >
      <div
        className="flex flex-wrap items-center justify-between gap-2 bg-slate-900/70 border border-slate-700/50 rounded-xl px-3 sm:px-4 py-3 text-white backdrop-blur-sm shadow-lg shrink-0 z-10"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-2 sm:gap-3 min-w-0 flex-1">
          <h2 className="text-sm sm:text-base md:text-lg font-bold text-white truncate">
            مرفقات التقدير: <span className="text-blue-400">{estimate.desc}</span>
          </h2>
          {total > 1 && (
            <span className="bg-blue-600/30 text-blue-300 border border-blue-500/30 px-2.5 py-0.5 rounded-full text-xs font-bold shrink-0 tabular-nums">
              {activeIndex + 1} / {total}
            </span>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {currentItem && currentItem.data && (
            <button
              type="button"
              onClick={() =>
                void downloadStorageAsset(
                  currentItem.data || '',
                  currentItem.name || `attachment-${activeIndex + 1}`,
                )
              }
              className="flex items-center gap-1.5 px-3 py-1.5 min-h-[38px] bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg text-xs font-semibold border border-slate-700 transition-colors"
              title="تحميل الملف الحالي"
            >
              <Download className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">تحميل</span>
            </button>
          )}
          <button
            onClick={onClose}
            className="p-1.5 min-h-[38px] min-w-[38px] bg-red-500/20 hover:bg-red-500/40 text-red-300 border border-red-500/30 rounded-lg transition-colors flex items-center justify-center gap-1 text-xs font-bold"
            title="إغلاق (Esc)"
          >
            <X className="w-5 h-5" />
            <span className="hidden sm:inline text-[11px] opacity-75">Esc</span>
          </button>
        </div>
      </div>

      <div className="relative flex-1 flex items-center justify-center my-3 overflow-hidden min-h-0">
        {total > 1 && (
          <button
            onClick={handlePrev}
            className="absolute end-2 md:end-6 top-1/2 -translate-y-1/2 z-20 p-2.5 sm:p-3 rounded-full bg-slate-900/70 hover:bg-slate-800 text-white border border-slate-700/60 shadow-2xl backdrop-blur-sm transition-all"
            title="السابق (السهم الأيمن)"
          >
            <ChevronRight className="w-6 h-6 md:w-8 md:h-8" />
          </button>
        )}

        <div
          className="max-w-full max-h-full flex items-center justify-center p-2"
          onClick={(e) => e.stopPropagation()}
        >
          {isLoading ? (
            <div className="flex flex-col items-center justify-center p-12 text-slate-300 gap-3">
              <RefreshCw className="w-10 h-10 animate-spin text-blue-400" />
              <span className="text-sm font-semibold">جاري تحميل المرفقات الأصلية...</span>
            </div>
          ) : currentItem ? (
            isImage ? (
              <div className="relative group flex flex-col items-center justify-center">
                <img
                  src={resolveStorageAssetUrl(currentItem.data)}
                  crossOrigin="anonymous"
                  alt={currentItem.name || 'مرفق'}
                  className="max-h-[70dvh] max-w-[88vw] object-contain rounded-xl shadow-2xl border border-slate-700/40 bg-slate-900/40 transition-transform duration-200"
                />
                {currentItem.name && (
                  <div className="mt-2 text-xs text-slate-300 bg-slate-900/80 px-3 py-1 rounded-full border border-slate-700/50 backdrop-blur-sm truncate max-w-[80vw]">
                    {currentItem.name}
                  </div>
                )}
              </div>
            ) : (
              <div className="bg-slate-900/90 border border-slate-700 rounded-2xl p-6 sm:p-10 flex flex-col items-center justify-center text-center shadow-2xl max-w-md">
                <div className="p-4 bg-blue-600/20 text-blue-400 rounded-2xl mb-4 border border-blue-500/30">
                  <FileText className="w-16 h-16" />
                </div>
                <h3 className="font-bold text-lg text-white mb-2">
                  {currentItem.name || 'ملف مرفق غير مدعوم للعرض المباشر'}
                </h3>
                <p className="text-slate-400 text-xs mb-6">
                  هذا الملف ليس صورة مباشرة، يمكنك تحميله واستعراضه على جهازك.
                </p>
                <button
                  type="button"
                  onClick={() =>
                    void downloadStorageAsset(currentItem.data || '', currentItem.name || 'file')
                  }
                  className="px-5 py-2.5 min-h-[38px] bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-sm font-bold shadow-lg transition-colors flex items-center gap-2"
                >
                  <Download className="w-4 h-4" /> تحميل الملف
                </button>
              </div>
            )
          ) : (
            <div className="text-slate-400 text-sm">لا يوجد مرفقات للعرض</div>
          )}
        </div>

        {total > 1 && (
          <button
            onClick={handleNext}
            className="absolute start-2 md:start-6 top-1/2 -translate-y-1/2 z-20 p-2.5 sm:p-3 rounded-full bg-slate-900/70 hover:bg-slate-800 text-white border border-slate-700/60 shadow-2xl backdrop-blur-sm transition-all"
            title="التالي (السهم الأيسر)"
          >
            <ChevronLeft className="w-6 h-6 md:w-8 md:h-8" />
          </button>
        )}
      </div>

      {total > 1 && (
        <div
          className="flex items-center justify-center gap-2.5 overflow-x-auto py-2 px-4 bg-slate-900/70 border border-slate-700/50 rounded-xl backdrop-blur-sm shrink-0 z-10 max-w-full sm:max-w-2xl mx-auto scrollbar-thin"
          onClick={(e) => e.stopPropagation()}
        >
          {list.map((att: AttachmentItem, idx: number) => {
            const isImg = isImageAttachment(att);
            const isActive = idx === activeIndex;
            return (
              <button
                key={idx}
                onClick={() => setActiveIndex(idx)}
                className={`relative w-14 h-14 md:w-16 md:h-16 rounded-lg overflow-hidden border-2 transition-all flex items-center justify-center shrink-0 ${
                  isActive
                    ? 'border-blue-400 ring-2 ring-blue-500/50 scale-105 bg-blue-900/30'
                    : 'border-slate-700/80 opacity-60 hover:opacity-100 hover:border-slate-500 bg-slate-800'
                }`}
                title={att.name || `مرفق ${idx + 1}`}
              >
                {isImg ? (
                  <img
                    src={resolveStorageAssetUrl(att.data)}
                    crossOrigin="anonymous"
                    alt=""
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <FileText className="w-6 h-6 text-slate-400" />
                )}
                <span className="absolute bottom-0 right-0 left-0 bg-black/60 text-[9px] text-white text-center font-bold">
                  {idx + 1}
                </span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
