import React, { useState } from 'react';
import { Eye } from 'lucide-react';
import type { TenantProfile } from '../../../api/onboardingApi';
import { CompanyPrintHeader } from '../../../components/print/CompanyPrintHeader';
import { formatInvoiceCustomerSalutation } from '../../../components/print/printHeader';
import { useI18n } from '../../../context/I18nContext';
import { Card } from '../../../components/ui/Card';
import { SegmentedControl } from '../SettingsParts';
import type { AppSettings, PrintHeaderConfig, PrintHeaderMode } from '../../../types/index';

export interface PrintHeaderLivePreviewProps {
  appSettings: AppSettings;
  config: PrintHeaderConfig;
  tenantProfile?: Partial<TenantProfile> | null;
}

export const PrintHeaderLivePreview: React.FC<PrintHeaderLivePreviewProps> = ({
  appSettings,
  config,
  tenantProfile,
}) => {
  const { t } = useI18n();
  const [previewMode, setPreviewMode] = useState<PrintHeaderMode>(config.defaultMode || 'standard');

  const modes: Array<{ id: PrintHeaderMode; label: string }> = [
    { id: 'standard', label: t('printLayout.modeStandard') },
    { id: 'compact', label: t('printLayout.modeCompact') },
    { id: 'hr', label: t('printLayout.modeHr') },
  ];

  return (
    <Card className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-bold text-ink flex items-center gap-2">
          <Eye className="w-5 h-5 text-brand-primary" aria-hidden="true" />
          <span>{t('printLayout.livePreviewTitle')}</span>
        </h3>
        <SegmentedControl<PrintHeaderMode>
          ariaLabel={t('printLayout.livePreviewTitle')}
          value={previewMode}
          onChange={setPreviewMode}
          options={modes.map((m) => ({ value: m.id, label: m.label }))}
        />
      </div>

      <div className="overflow-x-auto pb-2 flex justify-center rounded-control bg-surface-muted pt-4">
        <div
          className="print-page !mb-0 !p-8 text-slate-900"
          style={{ zoom: 0.56, minHeight: '520px' }}
        >
          {config.hideHeaderForPreprinted && (
            <div className="text-[11px] text-amber-700 bg-amber-50 border border-dashed border-amber-300 rounded px-2 py-0.5 mb-1 text-center font-bold">
              مساحة محجوزة للورق المروّس مسبقاً ({config.preprintedTopMarginMm}mm)
            </div>
          )}

          <CompanyPrintHeader
            appSettings={{ ...appSettings, printHeaderConfig: config }}
            mode={previewMode}
            tenantProfile={tenantProfile}
            configOverride={config}
          />

          <div className="flex justify-between items-end bg-slate-50 p-4 rounded-lg border border-slate-200 mb-5">
            <div>
              <div className="text-xl font-black text-slate-900 mb-1">
                {previewMode === 'standard'
                  ? 'فاتورة نهائية'
                  : previewMode === 'compact'
                    ? 'أمر تصنيع / تقدير'
                    : 'كشف مسير رواتب'}
              </div>
              <div className="text-sm text-slate-600 font-mono">Ref-001 • 2026-11-28</div>
            </div>
            {previewMode === 'standard' && (
              <div className="text-base font-bold text-slate-900">
                {formatInvoiceCustomerSalutation('شركة الأفق للمقاولات', config.customerSalutationStyle)}
                {config.showCustomerPhone && (
                  <div className="text-sm font-normal text-slate-600">
                    رقم الهاتف: <span dir="ltr" className="font-mono">0912345678</span>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="space-y-2.5 opacity-60">
            <div className="h-8 bg-slate-200 rounded" />
            <div className="h-6 bg-slate-100 rounded border border-slate-200" />
            <div className="h-6 bg-slate-100 rounded border border-slate-200" />
            <div className="h-6 bg-slate-100 rounded border border-slate-200 w-3/4" />
          </div>
        </div>
      </div>
    </Card>
  );
};
