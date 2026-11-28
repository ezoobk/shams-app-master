import React, { useCallback, useEffect, useState } from 'react';
import {
  Paperclip,
  ChevronRight,
  ChevronLeft,
  ZoomIn,
  ZoomOut,
  RotateCw,
  X,
  FileText,
  Download,
  Loader2,
} from 'lucide-react';
import {
  downloadStorageAsset,
  fetchPdfBlobUrl,
  isImageAttachment,
  isPdfAttachment,
  resolveAttachmentSource,
} from '../../../api/storageApi';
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
  const handlePrev = useCallback(() => {
    setActiveSideAttachmentIdx((prev) => (prev > 0 ? prev - 1 : attachments.length - 1));
    setSideViewerZoom(1);
    setSideViewerRotation(0);
  }, [attachments.length, setActiveSideAttachmentIdx, setSideViewerZoom, setSideViewerRotation]);

  const handleNext = useCallback(() => {
    setActiveSideAttachmentIdx((prev) => (prev < attachments.length - 1 ? prev + 1 : 0));
    setSideViewerZoom(1);
    setSideViewerRotation(0);
  }, [attachments.length, setActiveSideAttachmentIdx, setSideViewerZoom, setSideViewerRotation]);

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
  }, [attachments.length, handlePrev, handleNext]);

  const currentAtt = attachments[activeSideAttachmentIdx] || attachments[0];
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);
  const [isLoadingPdf, setIsLoadingPdf] = useState(false);
  const [pdfError, setPdfError] = useState('');

  useEffect(() => {
    if (!currentAtt || !isPdfAttachment(currentAtt)) {
      setPdfBlobUrl(null);
      setIsLoadingPdf(false);
      setPdfError('');
      return;
    }

    const controller = new AbortController();
    let createdBlobUrl: string | null = null;
    setIsLoadingPdf(true);
    setPdfError('');

    void fetchPdfBlobUrl(resolveAttachmentSource(currentAtt), controller.signal)
      .then((url) => {
        if (url.startsWith('blob:')) createdBlobUrl = url;
        setPdfBlobUrl(url);
      })
      .catch((err: unknown) => {
        if (controller.signal.aborted) return;
        setPdfBlobUrl(null);
        setPdfError(err instanceof Error ? err.message : 'تعذر معاينة ملف PDF.');
      })
      .finally(() => {
        if (!controller.signal.aborted) setIsLoadingPdf(false);
      });

    return () => {
      controller.abort();
      if (createdBlobUrl) URL.revokeObjectURL(createdBlobUrl);
    };
  }, [currentAtt]);

  if (attachments.length === 0) return null;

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
            <div className="flex items-center bg-slate-700/80 rounded-lg p-0.5 me-2 border border-slate-600">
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
            className="p-1.5 hover:bg-red-500/20 hover:text-red-400 rounded text-slate-400 transition-colors me-1"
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

          if (isImageAttachment(currentAtt)) {
            return (
              <div
                className="transition-transform duration-200 ease-out origin-center"
                style={{
                  transform: `scale(${sideViewerZoom}) rotate(${sideViewerRotation}deg)`,
                }}
              >
                <img
                  src={resolveAttachmentSource(currentAtt)}
                  crossOrigin="anonymous"
                  alt={currentAtt.name}
                  className="max-w-full max-h-[72vh] object-contain rounded shadow-2xl border border-slate-700/50"
                />
              </div>
            );
          }

          if (isPdfAttachment(currentAtt)) {
            return (
              <div className="w-full h-full flex flex-col gap-2 min-h-[500px]">
                <div className="flex items-center justify-between bg-slate-800/80 px-3 py-1.5 rounded-lg border border-slate-700 text-xs text-slate-200">
                  <span className="truncate font-medium">{currentAtt.name}</span>
                  <button
                    type="button"
                    onClick={() => void downloadStorageAsset(resolveAttachmentSource(currentAtt), currentAtt.name || 'document.pdf')}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded bg-indigo-600 hover:bg-indigo-700 text-white font-bold transition-colors shrink-0"
                  >
                    <Download className="w-3.5 h-3.5" />
                    تحميل PDF
                  </button>
                </div>
                {isLoadingPdf ? (
                  <div className="flex-1 flex flex-col items-center justify-center text-slate-300 gap-2">
                    <Loader2 className="w-8 h-8 animate-spin text-indigo-400" />
                    <span className="text-xs">جاري تحميل معاينة PDF...</span>
                  </div>
                ) : pdfBlobUrl ? (
                  <iframe
                    src={pdfBlobUrl}
                    title={currentAtt.name}
                    className="w-full flex-1 min-h-[460px] rounded border border-slate-700 bg-white"
                  />
                ) : (
                  <div className="flex-1 flex flex-col items-center justify-center text-slate-300 p-6 text-center gap-3">
                    <FileText className="w-12 h-12 text-indigo-400" />
                    <div className="text-xs text-red-300">{pdfError || 'تعذر فتح المعاينة المباشرة لملف PDF.'}</div>
                    <button
                      type="button"
                      onClick={() => void downloadStorageAsset(resolveAttachmentSource(currentAtt), currentAtt.name || 'document.pdf')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold"
                    >
                      <Download className="w-4 h-4" />
                      تحميل الملف
                    </button>
                  </div>
                )}
              </div>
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
                {isImageAttachment(att) ? (
                  <img src={resolveAttachmentSource(att)} crossOrigin="anonymous" alt="" className="w-full h-full object-cover" />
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
