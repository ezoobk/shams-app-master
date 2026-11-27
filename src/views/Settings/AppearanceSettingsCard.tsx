import React from 'react';
import { Palette, Monitor, Check } from 'lucide-react';
import type { BrandAccent } from '../../types';
import { useI18n } from '../../context/I18nContext';
import {
  BRAND_ACCENTS,
  resolveBrandAccent,
  type FontScale,
  type TableDensity,
  useUIPreferences,
} from '../../hooks/useUIPreferences';

export interface AppearanceSettingsCardProps {
  brandAccent?: BrandAccent;
  onChangeBrandAccent: (accent: BrandAccent) => void;
  canManageBrand: boolean;
  isReadOnly?: boolean;
}

const ACCENT_META: Record<BrandAccent, { swatchClass: string; labelKey: 'appearance.accentBlue' | 'appearance.accentIndigo' | 'appearance.accentEmerald' | 'appearance.accentSlate' | 'appearance.accentTeal' }> = {
  blue: { swatchClass: 'bg-blue-600', labelKey: 'appearance.accentBlue' },
  indigo: { swatchClass: 'bg-indigo-600', labelKey: 'appearance.accentIndigo' },
  emerald: { swatchClass: 'bg-emerald-600', labelKey: 'appearance.accentEmerald' },
  slate: { swatchClass: 'bg-slate-700', labelKey: 'appearance.accentSlate' },
  teal: { swatchClass: 'bg-teal-600', labelKey: 'appearance.accentTeal' },
};

export const AppearanceSettingsCard: React.FC<AppearanceSettingsCardProps> = ({
  brandAccent,
  onChangeBrandAccent,
  canManageBrand,
  isReadOnly = false,
}) => {
  const { t } = useI18n();
  const { preferences, updatePreferences } = useUIPreferences(brandAccent);
  const activeAccent = resolveBrandAccent(brandAccent);
  const brandDisabled = !canManageBrand || isReadOnly;

  return (
    <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm mt-6 space-y-6">
      {/* Company Brand Accent (Synced via appSettings for admins) */}
      <div>
        <h3 className="text-base font-black text-slate-800 flex items-center gap-2 mb-1">
          <Palette className="w-5 h-5 text-brand-primary" />
          <span>{t('appearance.brandSectionTitle')}</span>
        </h3>
        <p className="text-xs text-slate-500 mb-3">{t('appearance.brandAccentHint')}</p>

        <div className="text-xs font-bold text-slate-700 mb-2">{t('appearance.brandAccentLabel')}</div>
        <div className="flex flex-wrap gap-2.5">
          {BRAND_ACCENTS.map((accent) => {
            const meta = ACCENT_META[accent];
            const isSelected = activeAccent === accent;
            return (
              <button
                key={accent}
                type="button"
                disabled={brandDisabled}
                onClick={() => onChangeBrandAccent(accent)}
                className={`inline-flex items-center gap-2 px-3 py-2 rounded-xl border text-xs font-bold transition-all disabled:opacity-50 disabled:cursor-not-allowed ${
                  isSelected
                    ? 'border-slate-800 bg-slate-50 text-slate-900 shadow-xs'
                    : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                }`}
              >
                <span className={`w-4 h-4 rounded-full flex items-center justify-center text-white ${meta.swatchClass}`}>
                  {isSelected && <Check className="w-3 h-3" />}
                </span>
                <span>{t(meta.labelKey)}</span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="h-px bg-slate-100" />

      {/* Device-Local Display Preferences */}
      <div>
        <h3 className="text-base font-black text-slate-800 flex items-center gap-2 mb-1">
          <Monitor className="w-5 h-5 text-brand-primary" />
          <span>{t('appearance.deviceSectionTitle')}</span>
        </h3>
        <p className="text-xs text-slate-500 mb-4">{t('appearance.deviceLocalOnlyNote')}</p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <div className="text-xs font-bold text-slate-700 mb-2">{t('appearance.tableDensityLabel')}</div>
            <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200">
              {(['comfortable', 'compact'] as TableDensity[]).map((density) => {
                const active = preferences.tableDensity === density;
                return (
                  <button
                    key={density}
                    type="button"
                    onClick={() => updatePreferences({ tableDensity: density })}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                      active ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {density === 'comfortable'
                      ? t('appearance.densityComfortable')
                      : t('appearance.densityCompact')}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <div className="text-xs font-bold text-slate-700 mb-2">{t('appearance.fontScaleLabel')}</div>
            <div className="inline-flex rounded-xl bg-slate-100 p-1 border border-slate-200">
              {(['normal', 'large'] as FontScale[]).map((scale) => {
                const active = preferences.fontScale === scale;
                return (
                  <button
                    key={scale}
                    type="button"
                    onClick={() => updatePreferences({ fontScale: scale })}
                    className={`px-3 py-1.5 rounded-lg text-xs font-bold transition-colors ${
                      active ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {scale === 'normal' ? t('appearance.fontNormal') : t('appearance.fontLarge')}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
