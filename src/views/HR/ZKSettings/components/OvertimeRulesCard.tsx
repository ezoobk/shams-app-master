import React from 'react';
import { Clock, TrendingUp } from 'lucide-react';
import { Card, CardHeader } from '../../../../components/ui/Card';
import { ChoiceCard } from '../../Employees/components/ChoiceCard';
import { controlClasses } from '../../../../components/ui/uiClasses';
import { NumberRule, type ZkFormSettings, type ZkSettingsPatch } from './ZkSettingsParts';

interface OvertimeRulesCardProps {
  formSettings: ZkFormSettings;
  onPatch: ZkSettingsPatch;
}

export const OvertimeRulesCard: React.FC<OvertimeRulesCardProps> = ({ formSettings, onPatch }) => {
  const scope = formSettings.overtimeThresholdScope || 'per_period';
  return (
    <Card as="section" className="space-y-5">
      <CardHeader
        icon={TrendingUp}
        title="القاعدة العامة لاحتساب ساعات العمل الإضافي (Overtime)"
        description='تُطبق هذه القاعدة العامة تلقائياً على جميع الموظفين الذين تم ضبط احتساب الإضافي لديهم على "حسب القاعدة العامة".'
        className="!mb-0"
      />

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2" role="radiogroup" aria-label="طريقة احتساب الإضافي">
        <div className="space-y-2">
          <ChoiceCard
            name="genOtMode"
            checked={formSettings.generalOvertimeMode === 'percent'}
            onSelect={() => onPatch({ generalOvertimeMode: 'percent' })}
            title="نسبة مئوية مضافة من أجر ساعة الموظف"
            description="تُحسب قيمة ساعة الإضافي كنسبة من قيمة الساعة العادية للموظف (مثلاً 1.25x = 125%)."
          />
          {formSettings.generalOvertimeMode === 'percent' && (
            <label className="flex items-center gap-2 ps-3">
              <input
                type="number"
                aria-label="نسبة الإضافي"
                value={formSettings.generalOvertimePercent}
                onChange={e => onPatch({ generalOvertimePercent: Number(e.target.value) })}
                className={controlClasses({ className: 'w-24 text-center font-mono font-bold' })}
              />
              <span className="text-xs font-semibold text-ink-muted">% (مثال: 125% أو 150%)</span>
            </label>
          )}
        </div>
        <div className="space-y-2">
          <ChoiceCard
            name="genOtMode"
            checked={formSettings.generalOvertimeMode === 'fixed'}
            onSelect={() => onPatch({ generalOvertimeMode: 'fixed' })}
            title="قيمة نقدية ثابتة مقابل كل ساعة"
            description="مبلغ مالي ثابت يُصرف للموظف عن كل ساعة عمل إضافية بغض النظر عن راتبه الأساسي."
          />
          {formSettings.generalOvertimeMode === 'fixed' && (
            <label className="flex items-center gap-2 ps-3">
              <input
                type="number"
                aria-label="قيمة ساعة الإضافي"
                value={formSettings.generalOvertimeFixedRate}
                onChange={e => onPatch({ generalOvertimeFixedRate: Number(e.target.value) })}
                className={controlClasses({ className: 'w-24 text-center font-mono font-bold' })}
              />
              <span className="text-xs font-semibold text-ink-muted">دينار ليبي / ساعة</span>
            </label>
          )}
        </div>
      </div>

      <div className="space-y-4 border-t border-border-subtle pt-4">
        <div>
          <h4 className="flex items-center gap-1.5 text-sm font-bold text-ink">
            <Clock className="h-4 w-4 text-brand-primary" aria-hidden />
            القاعدة العامة للحدين الأدنى والأعلى لاحتساب الإضافي
          </h4>
          <p className="mt-0.5 text-[11px] text-ink-muted">
            تحدد هذه الضوابط متى يبدأ احتساب الوقت الإضافي وما هو أقصى سقف مسموح به لمنع تسجيل أوقات طفيفة أو مفرطة
          </p>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-bold text-ink">نطاق تطبيق الحد الأدنى في الورديات المنقسمة أو المتعددة:</div>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2" role="radiogroup" aria-label="نطاق تطبيق الحد الأدنى">
            <ChoiceCard
              name="otScope"
              checked={scope === 'per_period'}
              onSelect={() => onPatch({ overtimeThresholdScope: 'per_period' })}
              title="لكل وردية / فترة مستقلة (موصى به)"
              description="يُشترط بلوغ الحد الأدنى في كل فترة على حدة؛ ولا تُجمع الدقائق العرضية بين الصباح والمساء (مثال: 20 دقيقة صباحاً و 20 دقيقة مساءً لا تُعتمد كإضافي إذا كان الحد الأدنى 30 دقيقة)."
            />
            <ChoiceCard
              name="otScope"
              checked={scope === 'daily_total'}
              onSelect={() => onPatch({ overtimeThresholdScope: 'daily_total' })}
              title="على إجمالي اليوم ككل"
              description="يتم تجميع كافة دقائق الإضافي من الصباح والمساء معاً أولاً، ثم مقارنة المجموع الكلي بالحد الأدنى."
            />
          </div>
        </div>

        <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
          <NumberRule
            label="الحد الأدنى لاحتساب الإضافي (بالدقائق)"
            unit="دقيقة"
            min={0}
            step={5}
            value={formSettings.minOvertimeMinutes !== undefined ? formSettings.minOvertimeMinutes : 30}
            onChange={v => onPatch({ minOvertimeMinutes: Math.max(0, v) })}
            hint="إذا كان الإضافي أقل من هذا الحد (مثلاً أقل من 30 دقيقة) يُهمل تماماً ولا يُحتسب."
          />
          <NumberRule
            label="الحد الأعلى للإضافي اليومي (بالساعات)"
            unit="ساعة / يوم"
            min={0}
            step={0.5}
            value={formSettings.maxDailyOvertimeHours !== undefined ? formSettings.maxDailyOvertimeHours : 4}
            onChange={v => onPatch({ maxDailyOvertimeHours: Math.max(0, v) })}
            hint="أقصى حد لساعات الإضافي المعتمدة في اليوم الواحد (0 لعدم وجود حد أعلى)."
          />
          <NumberRule
            label="الحد الأعلى للإضافي الشهري (اختياري)"
            unit="ساعة / شهر"
            min={0}
            step={1}
            value={formSettings.maxMonthlyOvertimeHours !== undefined ? formSettings.maxMonthlyOvertimeHours : 60}
            onChange={v => onPatch({ maxMonthlyOvertimeHours: Math.max(0, v) })}
            hint="سقف إجمالي ساعات الإضافي لشهر كامل (0 لعدم التقييد الشهري)."
          />
        </div>
      </div>
    </Card>
  );
};
