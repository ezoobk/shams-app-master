import React from 'react';
import { CheckCircle2, FileText, Loader2, RotateCcw } from 'lucide-react';
import { useI18n } from '../../../context/I18nContext';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { Card } from '../../../components/ui/Card';
import { Field, Input, Select } from '../../../components/ui/Field';
import { PageHeader } from '../../../components/ui/PageHeader';
import { ToggleBlock } from '../SettingsParts';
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
      <PageHeader
        title={t('printLayout.title')}
        subtitle={t('printLayout.subtitle')}
        icon={FileText}
        actions={
          <>
            {saveStatus === 'saving' && (
              <Badge tone="info" role="status">
                <Loader2 className="w-3.5 h-3.5 animate-spin" aria-hidden="true" />
                {t('printLayout.saving')}
              </Badge>
            )}
            {saveStatus === 'saved' && (
              <Badge tone="success" role="status">
                <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                {t('printLayout.saved')}
              </Badge>
            )}
            <Button
              variant="secondary"
              icon={RotateCcw}
              disabled={!canManage}
              onClick={() => void resetToDefaults()}
              className="text-danger-ink hover:bg-danger-soft hover:text-danger-ink"
            >
              {t('printLayout.resetDefaults')}
            </Button>
          </>
        }
      />

      <Card>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="md:col-span-2 space-y-3">
            <ToggleBlock
              disabled={!canManage}
              checked={draft.hideHeaderForPreprinted}
              onChange={(checked) => updateConfig({ hideHeaderForPreprinted: checked })}
              title={t('printLayout.preprintedLabel')}
              description={t('printLayout.preprintedHint')}
            />

            {draft.hideHeaderForPreprinted && (
              <div className="flex flex-wrap items-center gap-3 rounded-control border border-border-subtle bg-surface-muted p-4">
                <label htmlFor="preprinted-margin" className="text-sm font-medium text-ink">
                  {t('printLayout.topMarginMm')}:
                </label>
                <input
                  id="preprinted-margin"
                  type="range"
                  min={0}
                  max={90}
                  disabled={!canManage}
                  value={draft.preprintedTopMarginMm}
                  onChange={(e) => updateConfig({ preprintedTopMarginMm: Number(e.target.value) })}
                  className="flex-1 min-w-[160px] accent-brand-primary"
                />
                <Input
                  type="number"
                  min={0}
                  max={90}
                  disabled={!canManage}
                  aria-label={t('printLayout.topMarginMm')}
                  value={draft.preprintedTopMarginMm}
                  onChange={(e) => updateConfig({ preprintedTopMarginMm: Number(e.target.value) || 0 })}
                  className="w-20 text-center font-mono font-bold tabular-nums"
                />
                <span className="text-xs text-ink-muted" dir="ltr">
                  mm
                </span>
              </div>
            )}
          </div>

          <Field label={t('printLayout.logoPosition')}>
            {({ id }) => (
              <Select
                id={id}
                disabled={!canManage}
                value={draft.logoPosition}
                onChange={(e) => updateConfig({ logoPosition: e.target.value as PrintHeaderConfig['logoPosition'] })}
              >
                <option value="start">{t('printLayout.posStart')}</option>
                <option value="center">{t('printLayout.posCenter')}</option>
                <option value="end">{t('printLayout.posEnd')}</option>
              </Select>
            )}
          </Field>

          <Field label={t('printLayout.defaultMode')}>
            {({ id }) => (
              <Select
                id={id}
                disabled={!canManage}
                value={draft.defaultMode}
                onChange={(e) => updateConfig({ defaultMode: e.target.value as PrintHeaderMode })}
              >
                <option value="standard">{t('printLayout.modeStandard')}</option>
                <option value="compact">{t('printLayout.modeCompact')}</option>
                <option value="hr">{t('printLayout.modeHr')}</option>
              </Select>
            )}
          </Field>

          <Field label={t('printLayout.salutationLabel')}>
            {({ id }) => (
              <Select
                id={id}
                disabled={!canManage}
                value={draft.customerSalutationStyle}
                onChange={(e) => updateConfig({ customerSalutationStyle: e.target.value as CustomerSalutationStyle })}
              >
                <option value="formal_sada">{t('printLayout.salutationFormal')}</option>
                <option value="direct_label">{t('printLayout.salutationDirect')}</option>
              </Select>
            )}
          </Field>

          <div className="flex items-end">
            <label
              className={`flex items-center gap-2.5 min-h-10 text-sm font-medium text-ink ${
                canManage ? 'cursor-pointer' : 'opacity-65 cursor-not-allowed'
              }`}
            >
              <input
                type="checkbox"
                disabled={!canManage}
                checked={draft.showDivider}
                onChange={(e) => updateConfig({ showDivider: e.target.checked })}
                className="w-4 h-4 accent-brand-primary"
              />
              <span>{t('printLayout.showDivider')}</span>
            </label>
          </div>

          <div className="flex items-end">
            <label
              className={`flex items-center gap-2.5 min-h-10 text-sm font-medium text-ink ${
                canManage ? 'cursor-pointer' : 'opacity-65 cursor-not-allowed'
              }`}
            >
              <input
                type="checkbox"
                disabled={!canManage}
                checked={draft.showCustomerPhone}
                onChange={(e) => updateConfig({ showCustomerPhone: e.target.checked })}
                className="w-4 h-4 accent-brand-primary"
              />
              <span>{t('printLayout.showCustomerPhone')}</span>
            </label>
          </div>
        </div>
      </Card>

      <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 items-start">
        <Card>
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
        </Card>

        <PrintHeaderLivePreview appSettings={appSettings} config={draft} tenantProfile={tenantProfile} />
      </div>
    </div>
  );
};
