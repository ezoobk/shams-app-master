import React from 'react';
import { CheckCircle2, FileText, Loader2, RotateCcw } from 'lucide-react';
import { useI18n } from '../../../context/I18nContext';
import type { CustomerSalutationStyle, PrintHeaderConfig, PrintHeaderMode } from '../../../types/index';
import { PrintHeaderItemsEditor } from './PrintHeaderItemsEditor';
import { PrintHeaderLivePreview } from './PrintHeaderLivePreview';
import { usePrintHeaderSettings } from './usePrintHeaderSettings';

export const PrintLayoutSettingsSection: React.FC = () => {
  const { t } = useI18n();
  const {
    draft,
    canManage,
    saveStatus,
    uploadingItemId,
    appSettings,
    tenantProfile,
    updateConfig,
    addItem,
    updateItem,
    removeItem,
    moveItem,
    uploadItemImage,
    resetToDefaults,
  } = usePrintHeaderSettings();

  return (
    <div className="space-y-6">
      {/* Header & Status Bar */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-black text-slate-800 flex items-center gap-2">
            <FileText className="w-5 h-5 text-indigo-600" />
            <span>{t('printLayout.title')}</span>
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">{t('printLayout.subtitle')}</p>
        </div>

        <div className="flex items-center gap-3">
          {saveStatus === 'saving' && (
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-indigo-600 bg-indigo-50 px-3 py-1.5 rounded-lg">
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              {t('printLayout.saving')}
            </span>
          )}
          {saveStatus === 'saved' && (
            <span className="inline-flex items-center gap-1.5 text-xs font-bold text-emerald-700 bg-emerald-50 px-3 py-1.5 rounded-lg">
              <CheckCircle2 className="w-3.5 h-3.5" />
              {t('printLayout.saved')}
            </span>
          )}
          <button
            type="button"
            disabled={!canManage}
            onClick={() => void resetToDefaults()}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg text-xs font-bold border border-red-200 text-red-600 bg-red-50/50 hover:bg-red-50 disabled:opacity-45 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>{t('printLayout.resetDefaults')}</span>
          </button>
        </div>
      </div>

      {/* Main Options Card */}
      <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm grid grid-cols-1 md:grid-cols-2 gap-5">
        {/* Preprinted Letterhead Toggle & Margin */}
        <div className="md:col-span-2 bg-slate-50 p-4 rounded-xl border border-slate-200 space-y-3">
          <label className={`flex items-start gap-3 ${canManage ? 'cursor-pointer' : 'opacity-65 cursor-not-allowed'}`}>
            <input
              type="checkbox"
              disabled={!canManage}
              checked={draft.hideHeaderForPreprinted}
              onChange={(e) => updateConfig({ hideHeaderForPreprinted: e.target.checked })}
              className="mt-0.5 w-4 h-4 rounded text-indigo-600"
            />
            <div>
              <div className="font-bold text-sm text-slate-800">{t('printLayout.preprintedLabel')}</div>
              <div className="text-xs text-slate-500">{t('printLayout.preprintedHint')}</div>
            </div>
          </label>

          {draft.hideHeaderForPreprinted && (
            <div className="flex flex-wrap items-center gap-3 pt-2 border-t border-slate-200">
              <span className="text-xs font-bold text-slate-700">{t('printLayout.topMarginMm')}:</span>
              <input
                type="range"
                min={0}
                max={90}
                disabled={!canManage}
                value={draft.preprintedTopMarginMm}
                onChange={(e) => updateConfig({ preprintedTopMarginMm: Number(e.target.value) })}
                className="flex-1 min-w-[160px] accent-indigo-600"
              />
              <input
                type="number"
                min={0}
                max={90}
                disabled={!canManage}
                value={draft.preprintedTopMarginMm}
                onChange={(e) => updateConfig({ preprintedTopMarginMm: Number(e.target.value) || 0 })}
                className="w-20 px-2 py-1 border border-slate-300 rounded-lg text-center font-mono font-bold text-sm bg-white"
              />
              <span className="text-xs font-mono text-slate-500">mm</span>
            </div>
          )}
        </div>

        {/* Logo Position */}
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1.5">{t('printLayout.logoPosition')}</label>
          <select
            disabled={!canManage}
            value={draft.logoPosition}
            onChange={(e) => updateConfig({ logoPosition: e.target.value as PrintHeaderConfig['logoPosition'] })}
            className="w-full p-2 border border-slate-300 rounded-lg text-sm bg-white"
          >
            <option value="start">{t('printLayout.posStart')}</option>
            <option value="center">{t('printLayout.posCenter')}</option>
            <option value="end">{t('printLayout.posEnd')}</option>
          </select>
        </div>

        {/* Default Mode */}
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1.5">{t('printLayout.defaultMode')}</label>
          <select
            disabled={!canManage}
            value={draft.defaultMode}
            onChange={(e) => updateConfig({ defaultMode: e.target.value as PrintHeaderMode })}
            className="w-full p-2 border border-slate-300 rounded-lg text-sm bg-white"
          >
            <option value="standard">{t('printLayout.modeStandard')}</option>
            <option value="compact">{t('printLayout.modeCompact')}</option>
            <option value="hr">{t('printLayout.modeHr')}</option>
          </select>
        </div>

        {/* Invoice Customer Salutation */}
        <div>
          <label className="block text-xs font-bold text-slate-700 mb-1.5">{t('printLayout.salutationLabel')}</label>
          <select
            disabled={!canManage}
            value={draft.customerSalutationStyle}
            onChange={(e) => updateConfig({ customerSalutationStyle: e.target.value as CustomerSalutationStyle })}
            className="w-full p-2 border border-slate-300 rounded-lg text-sm bg-white"
          >
            <option value="formal_sada">{t('printLayout.salutationFormal')}</option>
            <option value="direct_label">{t('printLayout.salutationDirect')}</option>
          </select>
        </div>

        {/* Bottom Divider Toggle */}
        <div className="flex items-end pb-1.5">
          <label className={`flex items-center gap-2.5 text-sm font-bold text-slate-700 ${canManage ? 'cursor-pointer' : 'opacity-65'}`}>
            <input
              type="checkbox"
              disabled={!canManage}
              checked={draft.showDivider}
              onChange={(e) => updateConfig({ showDivider: e.target.checked })}
              className="w-4 h-4 rounded text-indigo-600"
            />
            <span>{t('printLayout.showDivider')}</span>
          </label>
        </div>
      </div>

      {/* Items Editor & Live Preview Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
        <div className="bg-white p-5 rounded-xl border border-slate-200 shadow-sm">
          <PrintHeaderItemsEditor
            items={draft.items}
            disabled={!canManage}
            uploadingItemId={uploadingItemId}
            onAddItem={addItem}
            onUpdateItem={updateItem}
            onMoveItem={moveItem}
            onRemoveItem={removeItem}
            onUploadImage={(id, file) => void uploadItemImage(id, file)}
          />
        </div>

        <PrintHeaderLivePreview
          appSettings={appSettings}
          config={draft}
          tenantProfile={tenantProfile}
        />
      </div>
    </div>
  );
};
