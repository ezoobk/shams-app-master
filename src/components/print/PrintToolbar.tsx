import React from 'react';
import {
  Printer,
  Receipt,
  Download,
  Sliders,
  Share2,
  ZoomIn,
  ZoomOut,
  Loader2,
  Stamp,
} from 'lucide-react';
import { usePrint } from '../../context/PrintContext';
import { useI18n } from '../../context/I18nContext';
import { supportsStampAndSignature } from './printControlsHelpers';
import type { AppSettings } from '../../types';

export interface PrintToolbarProps {
  onClose: () => void;
  appSettings: AppSettings;
  setAppSettings: React.Dispatch<React.SetStateAction<AppSettings>>;
  isExportingPDF: boolean;
  handleExportPDFBrowser: (asShare?: boolean) => Promise<void>;
  isCompactViewport: boolean;
  isMobileDevice?: boolean;
  mobileFitWidth: boolean;
  setMobileFitWidth: React.Dispatch<React.SetStateAction<boolean>>;
  handlePrintDirect: () => void;
  showPrintScaleSettings: boolean;
  setShowPrintScaleSettings: React.Dispatch<React.SetStateAction<boolean>>;
  availablePages: { id: string; title: string }[];
  excludedPages: string[];
  setExcludedPages: React.Dispatch<React.SetStateAction<string[]>>;
}

export const PrintToolbar: React.FC<PrintToolbarProps> = ({
  onClose,
  appSettings,
  setAppSettings,
  isExportingPDF,
  handleExportPDFBrowser,
  isCompactViewport,
  isMobileDevice = false,
  mobileFitWidth,
  setMobileFitWidth,
  handlePrintDirect,
  showPrintScaleSettings,
  setShowPrintScaleSettings,
  availablePages,
  excludedPages,
  setExcludedPages,
}) => {
  const {
    printData,
    printMode,
    setPrintMode,
    thermalNotice,
    includeStampAndSignature,
    setIncludeStampAndSignature,
  } = usePrint();
  const { t } = useI18n();
  const isInvoiceDoc = Boolean(printData?.type && printData.type !== 'PURCHASE_INVOICE' && printData.type.includes('INVOICE'));
  const isThermal = isInvoiceDoc && printMode === 'thermal_80mm';
  const showFitButton = isCompactViewport || isMobileDevice;
  const canToggleStamp = supportsStampAndSignature(printData, printMode);

  return (
    <div className="print:hidden sticky top-0 left-0 w-full bg-slate-900 text-white p-3 sm:p-4 shadow-xl flex flex-col gap-3 z-50 shrink-0 border-b border-slate-700">
      <div className="flex flex-wrap justify-between items-center gap-2">
        <div className="font-bold flex items-center gap-2">
          <Printer className="w-5 h-5 text-blue-400" />
          <span>{isThermal ? 'معاينة الإيصال الحراري (80mm POS)' : 'معاينة الطباعة للنسخة الورقية'}</span>
          {isInvoiceDoc && (
            <div className="inline-flex rounded-lg bg-slate-800 p-1 border border-slate-700 mr-2">
              <button
                type="button"
                onClick={() => setPrintMode('a4')}
                className={`px-2.5 py-1 rounded text-xs font-bold transition-colors ${
                  !isThermal ? 'bg-blue-600 text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                فاتورة A4
              </button>
              <button
                type="button"
                onClick={() => setPrintMode('thermal_80mm')}
                className={`px-2.5 py-1 rounded text-xs font-bold flex items-center gap-1 transition-colors ${
                  isThermal ? 'bg-emerald-600 text-white' : 'text-slate-300 hover:text-white'
                }`}
              >
                <Receipt className="w-3.5 h-3.5" />
                إيصال 80mm
              </button>
            </div>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2 md:gap-3">
          <button
            onClick={onClose}
            className="bg-slate-700 hover:bg-slate-600 px-4 md:px-5 py-2 rounded-lg font-bold transition-colors text-sm md:text-base"
          >
            إلغاء والرجوع
          </button>

          {!isThermal && (
            <button
              type="button"
              onClick={() => setShowPrintScaleSettings((prev) => !prev)}
              className={`px-3 md:px-4 py-2 rounded-lg font-bold flex items-center gap-2 transition-all text-sm md:text-base ${
                showPrintScaleSettings
                  ? 'bg-amber-600 text-white shadow-md ring-2 ring-amber-300'
                  : 'bg-slate-800 hover:bg-slate-700 text-amber-300 border border-amber-500/40'
              }`}
              title="تعديل مقياس وحجم خط المطبوعات"
            >
              <Sliders className="w-4 h-4 md:w-5 md:h-5 text-amber-400" />
              <span>
                تنسيق المطبوعات{' '}
                <span className="font-mono text-xs bg-slate-900/80 px-1.5 py-0.5 rounded border border-amber-500/30 font-bold">
                  {appSettings.printScale || 90}%
                </span>
              </span>
            </button>
          )}

          {!isThermal && (
            <>
              <button
                onClick={() => handleExportPDFBrowser(false)}
                disabled={isExportingPDF}
                className="bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 disabled:cursor-not-allowed px-4 md:px-5 py-2 rounded-lg font-bold flex items-center gap-2 transition-colors text-sm md:text-base shadow-sm"
              >
                {isExportingPDF ? <Loader2 className="w-4 h-4 md:w-5 md:h-5 animate-spin" /> : <Download className="w-4 h-4 md:w-5 md:h-5" />}
                {isExportingPDF ? 'جاري التصدير...' : 'حفظ كـ PDF'}
              </button>

              <button
                onClick={() => handleExportPDFBrowser(true)}
                disabled={isExportingPDF}
                className="bg-teal-600 hover:bg-teal-500 disabled:opacity-50 disabled:cursor-not-allowed px-3 md:px-4 py-2 rounded-lg font-bold flex items-center gap-2 transition-colors text-sm md:text-base shadow-sm"
                title="مشاركة أو إرسال الملف مباشرة عبر واتساب أو التطبيقات"
              >
                <Share2 className="w-4 h-4 md:w-5 md:h-5" />
                <span>مشاركة</span>
              </button>
            </>
          )}

          {canToggleStamp && (
            <button
              type="button"
              role="switch"
              aria-checked={includeStampAndSignature}
              onClick={() => setIncludeStampAndSignature((prev) => !prev)}
              className={`px-3 md:px-4 py-2 rounded-lg font-bold flex items-center gap-2 transition-all text-xs sm:text-sm ${
                includeStampAndSignature
                  ? 'bg-indigo-600 hover:bg-indigo-500 text-white shadow-sm ring-1 ring-indigo-300/60'
                  : 'bg-slate-800 hover:bg-slate-700 text-slate-300 border border-slate-600'
              }`}
              title={includeStampAndSignature ? t('print.includeStampAndSignature') : t('print.withoutStampAndSignature')}
            >
              <Stamp className="w-4 h-4 shrink-0" />
              <span>{t('print.stampAndSignature')}:</span>
              <span className="text-[11px] px-1.5 py-0.5 rounded bg-black/20">
                {includeStampAndSignature ? t('print.includeStampAndSignature') : t('print.withoutStampAndSignature')}
              </span>
            </button>
          )}

          {showFitButton && !isThermal && (
            <button
              type="button"
              onClick={() => setMobileFitWidth(!mobileFitWidth)}
              className={`px-3 py-2 rounded-lg font-bold flex items-center gap-1.5 transition-colors text-xs sm:text-sm shadow-sm ${
                mobileFitWidth
                  ? 'bg-cyan-600 text-white ring-2 ring-cyan-300'
                  : 'bg-slate-800 hover:bg-slate-700 text-cyan-300 border border-cyan-500/40'
              }`}
              title={mobileFitWidth ? t('print.zoomFull') : t('print.fitScreen')}
            >
              {mobileFitWidth ? <ZoomIn className="w-4 h-4" /> : <ZoomOut className="w-4 h-4" />}
              <span>{mobileFitWidth ? t('print.zoomFull') : t('print.fitScreen')}</span>
            </button>
          )}

          <button
            type="button"
            onClick={handlePrintDirect}
            className={`${isThermal ? 'bg-emerald-600 hover:bg-emerald-500' : 'bg-blue-600 hover:bg-blue-500'} px-4 md:px-5 py-2 rounded-lg font-bold flex items-center gap-2 transition-colors text-sm md:text-base shadow-sm`}
          >
            {isThermal ? <Receipt className="w-4 h-4 md:w-5 md:h-5" /> : <Printer className="w-4 h-4 md:w-5 md:h-5" />}
            {isThermal ? 'طباعة إيصال (80mm)' : t('print.printBtn')}
          </button>
        </div>
      </div>

      {thermalNotice && (
        <div className="bg-amber-500/15 border border-amber-400/50 text-amber-200 px-3 py-2 rounded-lg text-xs font-bold">
          {thermalNotice}
        </div>
      )}

      {!isThermal && showPrintScaleSettings && (
        <div className="bg-slate-800/95 border border-amber-500/40 p-3.5 rounded-xl text-white shadow-2xl flex flex-col gap-3 animate-in fade-in slide-in-from-top-2">
          <div className="flex flex-wrap justify-between items-center gap-2 pb-2 border-b border-slate-700/80">
            <div className="font-bold text-sm text-amber-300 flex items-center gap-2">
              <Sliders className="w-4 h-4 text-amber-400" />
              <span>إعدادات تنسيق المطبوعات والخطوط (Print Layout & Scale)</span>
            </div>
            <div className="text-xs text-slate-400">
              اضبط مقياس الصفحة ليناسب عدد البنود مع صندوق الاعتماد في صفحة واحدة دون انقسام.
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {[
              { scale: 80, label: '80%', desc: 'مدمج جداً (14-16 بند)' },
              { scale: 85, label: '85%', desc: 'مدمج (12-14 بند)' },
              { scale: 90, label: '90% ⭐', desc: 'مضغوط (موصى به - 10-12 بند)' },
              { scale: 95, label: '95%', desc: 'شبه عادي (8-10 بنود)' },
              { scale: 100, label: '100%', desc: 'عادي (للمستندات القصيرة)' },
            ].map((item) => (
              <button
                key={item.scale}
                type="button"
                onClick={() => setAppSettings((prev) => ({ ...prev, printScale: item.scale }))}
                className={`px-3 py-1.5 rounded-lg border text-xs font-bold transition-all flex items-center gap-1.5 ${
                  (appSettings.printScale || 90) === item.scale
                    ? 'border-amber-400 bg-amber-500/25 text-amber-200 ring-2 ring-amber-400/50 shadow-sm'
                    : 'border-slate-700 bg-slate-900/60 hover:bg-slate-700 text-slate-300'
                }`}
              >
                <span className="font-mono">{item.label}</span>
                <span className="text-[10px] text-slate-400 font-normal">({item.desc})</span>
              </button>
            ))}

            <div className="mr-auto flex items-center gap-2.5 bg-slate-900/90 px-3 py-1.5 rounded-lg border border-slate-700">
              <span className="text-xs font-bold text-slate-300 shrink-0">ضبط يدوي:</span>
              <input
                type="range"
                min="75"
                max="105"
                step="1"
                value={appSettings.printScale || 90}
                onChange={(e) =>
                  setAppSettings((prev) => ({ ...prev, printScale: parseInt(e.target.value) || 90 }))
                }
                className="w-24 sm:w-32 h-1.5 bg-slate-700 rounded-lg appearance-none cursor-pointer accent-amber-500"
              />
              <span className="text-xs font-mono font-black text-amber-300 min-w-[38px] text-center">
                {appSettings.printScale || 90}%
              </span>
            </div>
          </div>
        </div>
      )}

      {!isThermal && (
        <div className="bg-slate-800 p-3 rounded-lg border border-slate-700 flex flex-wrap gap-2 items-center">
          <div className="text-sm font-bold text-slate-300 ml-2">تضمين في الطباعة:</div>
          {availablePages.map((page) => {
            const isExcluded = excludedPages.includes(page.id);
            return (
              <label
                key={page.id}
                className={`flex items-center gap-2 text-sm cursor-pointer select-none px-4 py-1.5 rounded-full border transition-colors ${
                  isExcluded
                    ? 'bg-slate-700 border-slate-600 text-slate-400 line-through'
                    : 'bg-blue-600 border-blue-500 text-white font-bold hover:bg-blue-500'
                }`}
              >
                <input
                  type="checkbox"
                  className="hidden"
                  checked={!isExcluded}
                  onChange={() => {
                    setExcludedPages((prev) =>
                      isExcluded ? prev.filter((p) => p !== page.id) : [...prev, page.id]
                    );
                  }}
                />
                {page.title}
              </label>
            );
          })}
        </div>
      )}
    </div>
  );
};
