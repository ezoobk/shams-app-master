import React, { useMemo } from 'react';
import { Factory, PackagePlus, RotateCcw } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { Card, CardHeader } from '../../components/ui/Card';
import { Field, Input, Select } from '../../components/ui/Field';
import { useSettings } from '../../context/SettingsContext';
import { useToast } from '../../context/ToastContext';
import { useConfirm } from '../../context/ConfirmContext';
import {
  INDUSTRY_KEYS,
  INDUSTRY_PROFILES,
  isIndustryKey,
  resolveIndustryKey,
  resolveProductFields,
  type ProductFieldConfig,
} from '../../config/industryProfiles';
import { resolveNumbering } from '../../config/productionBatch';
import { useStarterCatalog } from './useStarterCatalog';

export interface IndustryProfileCardProps {
  canManage: boolean;
}

/**
 * Lets a tenant admin pick the activity type, rename/hide/require the four product spec fields
 * shown on calculators, work orders and prints, and load the industry's starter catalog.
 */
export const IndustryProfileCard: React.FC<IndustryProfileCardProps> = ({ canManage }) => {
  const { appSettings, setAppSettings } = useSettings();
  const toast = useToast();
  const confirm = useConfirm();
  const starter = useStarterCatalog();

  const industry = resolveIndustryKey(appSettings.industry);
  const profile = INDUSTRY_PROFILES[industry];
  const fields = useMemo(() => resolveProductFields(appSettings), [appSettings]);

  const saveFields = (next: ProductFieldConfig[]) => {
    setAppSettings({
      ...appSettings,
      productFields: next.map((f) => ({ ...f })),
    });
  };

  const updateField = (key: ProductFieldConfig['key'], patch: Partial<ProductFieldConfig>) => {
    saveFields(
      fields.map((f) => {
        if (f.key !== key) return f;
        const merged = { ...f, ...patch };
        if (!merged.enabled) merged.required = false;
        return merged;
      }),
    );
  };

  const handleIndustryChange = async (value: string) => {
    if (!isIndustryKey(value) || value === industry) return;
    const hasCustomFields = Array.isArray(appSettings.productFields) && appSettings.productFields.length > 0;
    if (hasCustomFields) {
      const ok = await confirm({
        title: 'تغيير نوع النشاط',
        message:
          'سيتم استبدال تخصيصات حقول المنتج الحالية بالحقول الافتراضية للنشاط الجديد. البيانات المحفوظة لا تتأثر. هل تريد المتابعة؟',
        confirmText: 'تغيير النشاط',
      });
      if (!ok) return;
    }
    setAppSettings({ ...appSettings, industry: value, productFields: undefined });
    toast.success(`تم تغيير نوع النشاط إلى: ${INDUSTRY_PROFILES[value].labelAr}`);
  };

  const resetFields = () => {
    setAppSettings({ ...appSettings, productFields: undefined });
    toast.success('تمت استعادة الحقول الافتراضية للنشاط.');
  };

  const loadStarterData = async () => {
    const ok = await confirm({
      title: 'تحميل البيانات الأولية',
      message: `ستتم إضافة التصنيفات والمواد ومراحل العمل وبنودها المقترحة لنشاط "${profile.labelAr}". لن يتم حذف أو تعديل أي بيانات موجودة.`,
      confirmText: 'تحميل',
    });
    if (ok) await starter.load();
  };

  const check = (
    label: string,
    fieldLabel: string,
    checked: boolean,
    disabled: boolean,
    onChange: (checked: boolean) => void,
  ) => (
    <label
      className={`flex items-center justify-center gap-1.5 text-xs text-ink-muted ${disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}
    >
      <input
        disabled={disabled}
        type="checkbox"
        checked={checked}
        aria-label={`${label}: ${fieldLabel}`}
        onChange={(e) => onChange(e.target.checked)}
        className="w-4 h-4 accent-brand-primary disabled:cursor-not-allowed"
      />
      <span className="md:hidden" aria-hidden="true">
        {label}
      </span>
    </label>
  );

  return (
    <Card>
      <CardHeader
        title="نوع النشاط وحقول المنتج"
        description="تتحكم هذه الحقول في مسميات مواصفات المنتج في التسعير وأوامر العمل والفواتير والمطبوعات."
        icon={Factory}
        actions={
          <Button
            variant="soft"
            size="sm"
            icon={PackagePlus}
            data-guide="set-starter"
            loading={starter.isLoading}
            disabled={!canManage}
            onClick={() => void loadStarterData()}
          >
            تحميل البيانات الأولية للنشاط
          </Button>
        }
      />

      <Field
        label="نوع النشاط"
        className="mb-5 max-w-sm"
        hint="يغيّر مسميات الحقول فقط. الأقسام التي تفتحها باقتك حسب النشاط تغيّرها إدارة المنصة."
      >
        {({ id, describedBy }) => (
          <Select
            id={id}
            aria-describedby={describedBy}
            disabled={!canManage}
            value={industry}
            onChange={(e) => void handleIndustryChange(e.target.value)}
          >
            {INDUSTRY_KEYS.map((key) => (
              <option key={key} value={key}>
                {INDUSTRY_PROFILES[key].labelAr}
              </option>
            ))}
          </Select>
        )}
      </Field>

      <Field
        label="الترقيم المعتاد لأوامر التصنيع"
        className="mb-5 max-w-sm"
        hint="يُختار تلقائياً عند الإصدار، ويمكن تغييره لكل صنف. لا يغيّر الأوامر الصادرة."
      >
        {({ id, describedBy }) => (
          <Select
            id={id}
            aria-describedby={describedBy}
            disabled={!canManage}
            value={resolveNumbering(appSettings.workOrderNumbering)}
            onChange={(e) => {
              setAppSettings({ ...appSettings, workOrderNumbering: resolveNumbering(e.target.value) });
              toast.success('حُفظ ترقيم أوامر التصنيع المعتاد.');
            }}
          >
            <option value="unit">رقم لكل وحدة</option>
            <option value="batch">دفعة برقم واحد</option>
          </Select>
        )}
      </Field>

      <div className="space-y-2">
        <div
          className="hidden md:grid md:grid-cols-12 gap-2 text-xs font-semibold text-ink-muted px-2"
          aria-hidden="true"
        >
          <div className="md:col-span-4">اسم الحقل</div>
          <div className="md:col-span-2">النوع</div>
          <div className="md:col-span-2 text-center">مفعّل</div>
          <div className="md:col-span-2 text-center">إلزامي</div>
          <div className="md:col-span-2 text-center">يظهر في الطباعة</div>
        </div>
        {fields.map((f) => (
          <div
            key={f.key}
            className="grid grid-cols-[minmax(0,1fr)_7rem] md:grid-cols-12 gap-2 items-center rounded-control border border-border-subtle bg-surface-muted p-2"
          >
            <Input
              disabled={!canManage}
              type="text"
              value={f.label}
              onChange={(e) => updateField(f.key, { label: e.target.value })}
              className="md:col-span-4"
              aria-label="اسم الحقل"
            />
            <Select
              disabled={!canManage}
              value={f.type}
              onChange={(e) => updateField(f.key, { type: e.target.value === 'number' ? 'number' : 'text' })}
              className="md:col-span-2"
              aria-label={`نوع الحقل: ${f.label}`}
            >
              <option value="text">نص</option>
              <option value="number">رقم</option>
            </Select>
            <div className="col-span-2 grid grid-cols-3 gap-2 md:contents">
              <div className="md:col-span-2">
                {check('مفعّل', f.label, f.enabled, !canManage, (v) => updateField(f.key, { enabled: v }))}
              </div>
              <div className="md:col-span-2">
                {check('إلزامي', f.label, f.required, !canManage || !f.enabled, (v) =>
                  updateField(f.key, { required: v }),
                )}
              </div>
              <div className="md:col-span-2">
                {check('يظهر في الطباعة', f.label, f.showInPrint, !canManage || !f.enabled, (v) =>
                  updateField(f.key, { showInPrint: v }),
                )}
              </div>
            </div>
          </div>
        ))}
      </div>

      <div className="mt-3 flex justify-end">
        <Button variant="ghost" size="sm" icon={RotateCcw} disabled={!canManage} onClick={resetFields}>
          استعادة الحقول الافتراضية للنشاط
        </Button>
      </div>
    </Card>
  );
};
