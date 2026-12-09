import React from 'react';
import { Palette, Monitor, Check } from 'lucide-react';
import type { BrandAccent } from '../../types';
import { useI18n } from '../../context/I18nContext';
import { Card, CardHeader } from '../../components/ui/Card';
import { SegmentedControl } from './SettingsParts';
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

type AccentLabelKey =
  | 'appearance.accentDuha'
  | 'appearance.accentBlue'
  | 'appearance.accentIndigo'
  | 'appearance.accentEmerald'
  | 'appearance.accentSlate'
  | 'appearance.accentTeal';

// Fixed hex swatches: `bg-blue-*` and `bg-slate-*` follow the active accent and warm neutrals,
// so they cannot show what each choice looks like.
const ACCENT_META: Record<BrandAccent, { swatch: string; labelKey: AccentLabelKey }> = {
  duha: { swatch: '#b45309', labelKey: 'appearance.accentDuha' },
  blue: { swatch: '#2563eb', labelKey: 'appearance.accentBlue' },
  indigo: { swatch: '#4f46e5', labelKey: 'appearance.accentIndigo' },
  emerald: { swatch: '#059669', labelKey: 'appearance.accentEmerald' },
  slate: { swatch: '#334155', labelKey: 'appearance.accentSlate' },
  teal: { swatch: '#0d9488', labelKey: 'appearance.accentTeal' },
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
    <Card>
      <CardHeader title={t('appearance.brandSectionTitle')} description={t('appearance.brandAccentHint')} icon={Palette} />
      <div className="text-sm font-medium text-ink mb-2" id="brand-accent-label">
        {t('appearance.brandAccentLabel')}
      </div>
      <div className="flex flex-wrap gap-2" role="group" aria-labelledby="brand-accent-label">
        {BRAND_ACCENTS.map((accent) => {
          const meta = ACCENT_META[accent];
          const isSelected = activeAccent === accent;
          return (
            <button
              key={accent}
              type="button"
              disabled={brandDisabled}
              aria-pressed={isSelected}
              onClick={() => onChangeBrandAccent(accent)}
              className={`inline-flex items-center gap-2 h-9 px-3 rounded-control border text-xs font-semibold transition-colors cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed ${
                isSelected
                  ? 'border-ink bg-surface-muted text-ink'
                  : 'border-border-subtle bg-surface-card text-ink-muted hover:border-border-strong hover:text-ink'
              }`}
            >
              <span
                className="w-4 h-4 rounded-full flex items-center justify-center text-white"
                style={{ backgroundColor: meta.swatch }}
                aria-hidden="true"
              >
                {isSelected && <Check className="w-3 h-3" />}
              </span>
              <span>{t(meta.labelKey)}</span>
            </button>
          );
        })}
      </div>

      <div className="mt-6 pt-5 border-t border-border-subtle">
        <CardHeader title={t('appearance.deviceSectionTitle')} description={t('appearance.deviceLocalOnlyNote')} icon={Monitor} />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <div className="text-sm font-medium text-ink mb-2">{t('appearance.tableDensityLabel')}</div>
            <SegmentedControl<TableDensity>
              ariaLabel={t('appearance.tableDensityLabel')}
              value={preferences.tableDensity}
              onChange={(density) => updatePreferences({ tableDensity: density })}
              options={[
                { value: 'comfortable', label: t('appearance.densityComfortable') },
                { value: 'compact', label: t('appearance.densityCompact') },
              ]}
            />
          </div>
          <div>
            <div className="text-sm font-medium text-ink mb-2">{t('appearance.fontScaleLabel')}</div>
            <SegmentedControl<FontScale>
              ariaLabel={t('appearance.fontScaleLabel')}
              value={preferences.fontScale}
              onChange={(scale) => updatePreferences({ fontScale: scale })}
              options={[
                { value: 'normal', label: t('appearance.fontNormal') },
                { value: 'large', label: t('appearance.fontLarge') },
              ]}
            />
          </div>
        </div>
      </div>
    </Card>
  );
};
