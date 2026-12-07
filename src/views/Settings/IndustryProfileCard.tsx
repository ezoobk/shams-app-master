import React, { useMemo, useState } from 'react';
import { Factory, Loader2, PackagePlus, RotateCcw } from 'lucide-react';
import { useSettings } from '../../context/SettingsContext';
import { useEstimates } from '../../context/EstimatesContext';
import { useMaterials } from '../../context/MaterialsContext';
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
import { mergeStarterRows } from './industryStarterData';

export interface IndustryProfileCardProps {
  canManage: boolean;
}

/**
 * Lets a tenant admin pick the activity type, rename/hide/require the four product spec fields
 * shown on calculators, work orders and prints, and load the industry's starter catalog.
 */
export const IndustryProfileCard: React.FC<IndustryProfileCardProps> = ({ canManage }) => {
  const { appSettings, setAppSettings } = useSettings();
  const { setEstimateCategories } = useEstimates();
  const { setMasterMaterials, setWorksOf, setMasterItems } = useMaterials();
  const toast = useToast();
  const confirm = useConfirm();
  const [isLoadingStarter, setIsLoadingStarter] = useState(false);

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
      })
    );
  };

  const handleIndustryChange = async (value: string) => {
    if (!isIndustryKey(value) || value === industry) return;
    const hasCustomFields = Array.isArray(appSettings.productFields) && appSettings.productFields.length > 0;
    if (hasCustomFields) {
      const ok = await confirm({
        title: 'تغيير نوع النشاط',
        message: 'سيتم استبدال تخصيصات حقول المنتج الحالية بالحقول الافتراضية للنشاط الجديد. البيانات المحفوظة لا تتأثر. هل تريد المتابعة؟',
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
      message: `ستتم إضافة التصنيفات والمواد ومراحل العمل الافتراضية لنشاط "${profile.labelAr}". لن يتم حذف أو تعديل أي بيانات موجودة.`,
      confirmText: 'تحميل',
    });
    if (!ok) return;
    setIsLoadingStarter(true);
    try {
      const { starter } = profile;
      // Context setters persist through the collection diff/upsert pipeline (they return promises at runtime).
      await Promise.all([
        setEstimateCategories((prev) => mergeStarterRows(prev, starter.estimateCategories)),
        setMasterMaterials((prev) => mergeStarterRows(prev, starter.masterMaterials)),
        setWorksOf((prev) => mergeStarterRows(prev, starter.worksOf)),
        setMasterItems((prev) => mergeStarterRows(prev, starter.masterItems)),
      ]);
      toast.success('تم تحميل البيانات الأولية للنشاط بنجاح.');
    } catch {
      toast.error('تعذر حفظ بعض البيانات الأولية. يرجى المحاولة مرة أخرى.');
    } finally {
      setIsLoadingStarter(false);
    }
  };

  return (
    <div className="bg-white p-6 rounded-xl border border-slate-200 shadow-sm mt-6">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 pb-3 mb-4">
        <div>
          <h3 className="flex items-center gap-2 text-base font-black text-slate-900">
            <Factory className="w-5 h-5 text-indigo-600" />
            نوع النشاط وحقول المنتج
          </h3>
          <p className="text-xs text-slate-500 mt-0.5">
            تتحكم هذه الحقول في مسميات مواصفات المنتج في التسعير وأوامر العمل والفواتير والمطبوعات.
          </p>
        </div>
        <button
          type="button"
          disabled={!canManage || isLoadingStarter}
          onClick={() => void loadStarterData()}
          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-indigo-50 text-indigo-700 hover:bg-indigo-100 text-xs font-bold disabled:opacity-50"
        >
          {isLoadingStarter ? <Loader2 className="w-4 h-4 animate-spin" /> : <PackagePlus className="w-4 h-4" />}
          تحميل البيانات الأولية للنشاط
        </button>
      </div>

      <div className="mb-5 max-w-sm">
        <label className="block text-sm font-medium text-slate-700 mb-1">نوع النشاط</label>
        <select
          disabled={!canManage}
          value={industry}
          onChange={(e) => void handleIndustryChange(e.target.value)}
          className="w-full p-2 border border-slate-300 rounded outline-none bg-white disabled:bg-slate-50"
        >
          {INDUSTRY_KEYS.map((key) => (
            <option key={key} value={key}>
              {INDUSTRY_PROFILES[key].labelAr}
            </option>
          ))}
        </select>
      </div>

      <div className="space-y-2">
        <div className="hidden md:grid md:grid-cols-12 gap-2 text-[11px] font-bold text-slate-500 px-1">
          <div className="md:col-span-4">اسم الحقل</div>
          <div className="md:col-span-2">النوع</div>
          <div className="md:col-span-2 text-center">مفعّل</div>
          <div className="md:col-span-2 text-center">إلزامي</div>
          <div className="md:col-span-2 text-center">يظهر في الطباعة</div>
        </div>
        {fields.map((f) => (
          <div
            key={f.key}
            className="grid grid-cols-2 md:grid-cols-12 gap-2 items-center bg-slate-50 border border-slate-100 rounded-lg p-2"
          >
            <input
              disabled={!canManage}
              type="text"
              value={f.label}
              onChange={(e) => updateField(f.key, { label: e.target.value })}
              className="col-span-2 md:col-span-4 p-2 border border-slate-300 rounded text-sm outline-none bg-white disabled:bg-slate-50"
              aria-label="اسم الحقل"
            />
            <select
              disabled={!canManage}
              value={f.type}
              onChange={(e) => updateField(f.key, { type: e.target.value === 'number' ? 'number' : 'text' })}
              className="col-span-2 md:col-span-2 p-2 border border-slate-300 rounded text-sm outline-none bg-white disabled:bg-slate-50"
              aria-label="نوع الحقل"
            >
              <option value="text">نص</option>
              <option value="number">رقم</option>
            </select>
            <label className="md:col-span-2 flex items-center justify-center gap-1.5 text-xs text-slate-600">
              <input
                disabled={!canManage}
                type="checkbox"
                checked={f.enabled}
                onChange={(e) => updateField(f.key, { enabled: e.target.checked })}
              />
              <span className="md:hidden">مفعّل</span>
            </label>
            <label className="md:col-span-2 flex items-center justify-center gap-1.5 text-xs text-slate-600">
              <input
                disabled={!canManage || !f.enabled}
                type="checkbox"
                checked={f.required}
                onChange={(e) => updateField(f.key, { required: e.target.checked })}
              />
              <span className="md:hidden">إلزامي</span>
            </label>
            <label className="col-span-2 md:col-span-2 flex items-center justify-center gap-1.5 text-xs text-slate-600">
              <input
                disabled={!canManage || !f.enabled}
                type="checkbox"
                checked={f.showInPrint}
                onChange={(e) => updateField(f.key, { showInPrint: e.target.checked })}
              />
              <span className="md:hidden">يظهر في الطباعة</span>
            </label>
          </div>
        ))}
      </div>

      <div className="mt-3 flex justify-end">
        <button
          type="button"
          disabled={!canManage}
          onClick={resetFields}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-500 hover:text-slate-800 disabled:opacity-50"
        >
          <RotateCcw className="w-3.5 h-3.5" />
          استعادة الحقول الافتراضية للنشاط
        </button>
      </div>
    </div>
  );
};
