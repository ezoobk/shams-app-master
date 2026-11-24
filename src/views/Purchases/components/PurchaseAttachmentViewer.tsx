import React, { useEffect } from 'react';
import {
  Paperclip,
  ChevronRight,
  ChevronLeft,
  ZoomIn,
  ZoomOut,
  RotateCw,
  X,
  FileText,
} from 'lucide-react';
import type { AttachmentFile } from '../types';

export interface PurchaseAttachmentViewerProps {
  attachments: AttachmentFile[];
  activeSideAttachmentIdx: number;
  setActiveSideAttachmentIdx: React.Dispatch<React.SetStateAction<number>>;
  sideViewerZoom: number;
  setSideViewerZoom: React.Dispatch<React.SetStateAction<number>>;
  sideViewerRotation: number;
  setSideViewerRotation: React.Dispatch<React.SetStateAction<number>>;
  onClose: () => void;
}

export const PurchaseAttachmentViewer: React.FC<PurchaseAttachmentViewerProps> = ({
  attachments,
  activeSideAttachmentIdx,
  setActiveSideAttachmentIdx,
  sideViewerZoom,
  setSideViewerZoom,
  sideViewerRotation,
  setSideViewerRotation,
  onClose,
}) => {
  const handlePrev = () => {
    setActiveSideAttachmentIdx((prev) => (prev > 0 ? prev - 1 : attachments.length - 1));
    setSideViewerZoom(1);
    setSideViewerRotation(0);
  };

  const handleNext = () => {
    setActiveSideAttachmentIdx((prev) => (prev < attachments.length - 1 ? prev + 1 : 0));
    setSideViewerZoom(1);
    setSideViewerRotation(0);
  };

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const isInput = ['INPUT', 'TEXTAREA', 'SELECT'].includes((e.target as HTMLElement)?.tagName);
      if (isInput) return;
      if (attachments.length > 1) {
        if (e.key === 'ArrowRight') {
          e.preventDefault();
          handlePrev();
        } else if (e.key === 'ArrowLeft') {
          e.preventDefault();
          handleNext();
        }
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [attachments.length]);

  if (attachments.length === 0) return null;

  const currentAtt = attachments[activeSideAttachmentIdx] || attachments[0];

  return (
    <div className="w-full lg:w-5/12 xl:w-1/2 bg-slate-900 flex flex-col h-full overflow-hidden select-none border-t lg:border-t-0">
      {/* Top Header of Side Viewer */}
      <div className="bg-slate-800 text-white px-3 sm:px-4 py-2.5 flex items-center justify-between border-b border-slate-700 shrink-0">
        <div className="flex items-center gap-2">
          <Paperclip className="w-4 h-4 text-indigo-400" />
          <span className="font-bold text-xs sm:text-sm">معاينة الفاتورة الورقية</span>
          <span className="text-[11px] bg-slate-700 text-slate-300 px-2 py-0.5 rounded-full font-mono">
            {activeSideAttachmentIdx + 1} / {attachments.length}
          </span>
        </div>

        {/* Navigation Arrows & Zoom Tools */}
        <div className="flex items-center gap-1">
          {attachments.length > 1 && (
            <div className="flex items-center bg-slate-700/80 rounded-lg p-0.5 ml-2 border border-slate-600">
              <button
                type="button"
                onClick={handlePrev}
                className="p-1 hover:bg-slate-600 rounded text-slate-200 hover:text-white transition-colors"
                title="الصورة السابقة"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
              <span className="text-[11px] px-2 font-mono font-bold text-slate-300">
                {activeSideAttachmentIdx + 1} من {attachments.length}
              </span>
              <button
                type="button"
                onClick={handleNext}
                className="p-1 hover:bg-slate-600 rounded text-slate-200 hover:text-white transition-colors"
                title="الصورة التالية"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setSideViewerZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
            className="p-1.5 hover:bg-slate-700 rounded text-slate-300 hover:text-white transition-colors"
            title="تصغير (-)"
          >
            <ZoomOut className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => {
              setSideViewerZoom(1);
              setSideViewerRotation(0);
            }}
            className="text-[11px] px-1.5 py-0.5 rounded hover:bg-slate-700 text-slate-300 font-mono"
            title="إعادة ضبط الحجم (100%)"
          >
            {Math.round(sideViewerZoom * 100)}%
          </button>

          <button
            type="button"
            onClick={() => setSideViewerZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}
            className="p-1.5 hover:bg-slate-700 rounded text-slate-300 hover:text-white transition-colors"
            title="تكبير (+)"
          >
            <ZoomIn className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={() => setSideViewerRotation((r) => (r + 90) % 360)}
            className="p-1.5 hover:bg-slate-700 rounded text-slate-300 hover:text-white transition-colors"
            title="تدوير الصورة 90°"
          >
            <RotateCw className="w-4 h-4" />
          </button>

          <button
            type="button"
            onClick={onClose}
            className="p-1.5 hover:bg-red-500/20 hover:text-red-400 rounded text-slate-400 transition-colors ml-1"
            title="تصغير وإخفاء العرض الجانبي"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      </div>

      {/* Main Preview Canvas */}
      <div className="flex-1 overflow-auto p-4 flex items-center justify-center relative bg-slate-950/70">
        {attachments.length > 1 && (
          <>
            <button
              type="button"
              onClick={handlePrev}
              className="absolute right-3 top-1/2 -translate-y-1/2 bg-slate-800/80 hover:bg-slate-700 text-white p-2.5 rounded-full shadow-lg backdrop-blur-sm border border-slate-600/50 transition-all z-10 hover:scale-110"
              title="السابق"
            >
              <ChevronRight className="w-5 h-5" />
            </button>
            <button
              type="button"
              onClick={handleNext}
              className="absolute left-3 top-1/2 -translate-y-1/2 bg-slate-800/80 hover:bg-slate-700 text-white p-2.5 rounded-full shadow-lg backdrop-blur-sm border border-slate-600/50 transition-all z-10 hover:scale-110"
              title="التالي"
            >
              <ChevronLeft className="w-5 h-5" />
            </button>
          </>
        )}

        {(() => {
          if (!currentAtt) return null;

          if (currentAtt.type?.startsWith('image/')) {
            return (
              <div
                className="transition-transform duration-200 ease-out origin-center"
                style={{
                  transform: `scale(${sideViewerZoom}) rotate(${sideViewerRotation}deg)`,
                }}
              >
                <img
                  src={currentAtt.data}
                  alt={currentAtt.name}
                  className="max-w-full max-h-[72vh] object-contain rounded shadow-2xl border border-slate-700/50"
                />
              </div>
            );
          }

          if (currentAtt.type === 'application/pdf') {
            return (
              <iframe
                src={currentAtt.data}
                title={currentAtt.name}
                className="w-full h-full min-h-[500px] rounded border border-slate-700 bg-white"
              />
            );
          }

          return (
            <div className="text-center text-slate-400 p-8">
              <FileText className="w-16 h-16 mx-auto mb-2 text-indigo-400" />
              <div className="font-bold text-sm text-slate-200">{currentAtt.name}</div>
              <div className="text-xs text-slate-500 mt-1">نوع الملف غير قابل للمعاينة المباشرة</div>
            </div>
          );
        })()}
      </div>

      {/* Bottom Thumbnails Strip */}
      {attachments.length > 1 && (
        <div className="bg-slate-800/90 border-t border-slate-700/80 p-2 flex items-center gap-2 overflow-x-auto shrink-0 scrollbar-thin">
          {attachments.map((att, idx) => {
            const isActive = idx === activeSideAttachmentIdx;
            return (
              <button
                key={idx}
                type="button"
                onClick={() => {
                  setActiveSideAttachmentIdx(idx);
                  setSideViewerZoom(1);
                  setSideViewerRotation(0);
                }}
                className={`w-12 h-12 rounded-lg overflow-hidden border-2 transition-all flex-shrink-0 relative ${
                  isActive
                    ? 'border-indigo-400 ring-2 ring-indigo-400/40 scale-105'
                    : 'border-slate-600 opacity-60 hover:opacity-100'
                }`}
                title={`صورة ${idx + 1}: ${att.name}`}
              >
                {att.type?.startsWith('image/') ? (
                  <img src={att.data} alt="" className="w-full h-full object-cover" />
                ) : (
                  <div className="w-full h-full bg-slate-700 flex items-center justify-center text-slate-300">
                    <FileText className="w-5 h-5" />
                  </div>
                )}
                <span className="absolute bottom-0 right-0 bg-black/70 text-white text-[9px] px-1 rounded-tl font-mono">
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
