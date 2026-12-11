import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { Card, CardHeader } from '../../../../components/ui/Card';
import { ChoiceCard } from '../../Employees/components/ChoiceCard';
import { NumberRule, type ZkFormSettings, type ZkSettingsPatch } from './ZkSettingsParts';

interface MissingPunchRuleCardProps {
  formSettings: ZkFormSettings;
  onPatch: ZkSettingsPatch;
}

export const MissingPunchRuleCard: React.FC<MissingPunchRuleCardProps> = ({ formSettings, onPatch }) => {
  const enabled = formSettings.missingPunchPenaltyEnabled !== false;
  const applyMode = formSettings.missingPunchApplyMode || 'per_punch';

  return (
    <Card as="section" className="space-y-5">
      <CardHeader
        icon={AlertTriangle}
        title="قاعدة خصم عدم وجود البصمة (البصمة المفردة أو الناقصة)"
        className="!mb-0"
        actions={
          <label className="flex cursor-pointer select-none items-center gap-2 rounded-control px-2 py-1.5 text-xs font-bold text-ink focus-within:ring-2 focus-within:ring-brand-soft-strong">
            <input
              type="checkbox"
              role="switch"
              aria-checked={enabled}
              checked={enabled}
              onChange={e => onPatch({ missingPunchPenaltyEnabled: e.target.checked })}
              className="h-4 w-4 accent-brand-primary"
            />
            {enabled ? 'مفعلة' : 'معطلة'}
          </label>
        }
      />

      <p className="text-xs leading-relaxed text-ink-muted">
        عند حضور الموظف وعدم تسجيله لبصمة الدخول أو الانصراف (تسجيل بصمة مفردة أو نقص بصمة وردية)، يُحتسب خصم تأخير
        بالساعات يحدده صاحب العمل تلقائياً ويُخصم من راتبه في تقرير المرتبات. وفي حال قام المسؤول بإجراء{' '}
        <strong className="text-ink">&quot;تعبئة سريعة&quot;</strong> للبصمة أو تسويتها يدوياً، يُلغى الخصم فوراً.
      </p>

      {enabled ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <NumberRule
              label="ساعات التأخير المحتسبة عند عدم وجود البصمة"
              unit="ساعات تأخير (الافتراضي: 3 ساعات)"
              min={0}
              step={0.5}
              value={formSettings.missingPunchPenaltyHours !== undefined ? formSettings.missingPunchPenaltyHours : 3}
              onChange={v => onPatch({ missingPunchPenaltyHours: Math.max(0, v) })}
              hint="مثال: عدم وجود بصمة خروج يحسب على الموظف تأخير 3 ساعات ويُخصم ما يقابلها من الراتب."
            />

            <div className="space-y-2">
              <div className="text-xs font-bold text-ink">آلية تطبيق الخصم</div>
              <div className="space-y-2" role="radiogroup" aria-label="آلية تطبيق الخصم">
                <ChoiceCard
                  name="missingPunchApplyMode"
                  checked={applyMode === 'per_punch'}
                  onSelect={() => onPatch({ missingPunchApplyMode: 'per_punch' })}
                  title="لكل بصمة مفقودة (موصى به)"
                  description="إذا نسي بصمة الخروج يُخصم 3 ساعات، وإذا نسي بصمتين في الوردية المنقسمة يُخصم 6 ساعات."
                />
                <ChoiceCard
                  name="missingPunchApplyMode"
                  checked={applyMode === 'per_day'}
                  onSelect={() => onPatch({ missingPunchApplyMode: 'per_day' })}
                  title="سقف ثابت مرة واحدة في اليوم"
                  description="يُطبق الخصم مرة واحدة فقط باليوم مهما تعددت البصمات المفقودة في الورديات المتعددة."
                />
              </div>
            </div>
          </div>

          <label className="flex cursor-pointer items-start gap-2.5 rounded-control bg-surface-muted p-3 focus-within:ring-2 focus-within:ring-brand-soft-strong">
            <input
              type="checkbox"
              checked={formSettings.missingPunchIncludeBreakPunches || false}
              onChange={e => onPatch({ missingPunchIncludeBreakPunches: e.target.checked })}
              className="mt-0.5 h-4 w-4 shrink-0 accent-brand-primary"
            />
            <span>
              <span className="block text-xs font-bold text-ink">
                تطبيق الخصم على بصمات استراحة الغداء في الورديات المنقسمة
              </span>
              <span className="mt-0.5 block text-[11px] text-ink-muted">
                افتراضياً غير مفعل؛ يتم خصم مدة الاستراحة تلقائياً من ساعات العمل دون معاقبة الموظف إذا التزم ببصمتي أول
                النهار وآخره.
              </span>
            </span>
          </label>
        </div>
      ) : (
        <p className="rounded-control bg-surface-muted p-3 text-xs text-ink-muted">
          تم تعطيل قاعدة خصم البصمة الناقصة. سيتم احتساب دوام نصف يوم افتراضي للبصمات المفردة دون خصم ساعات تأخير إضافية.
        </p>
      )}
    </Card>
  );
};
