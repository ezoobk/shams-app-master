import React from 'react';
import { Calendar } from 'lucide-react';
import { Card, CardHeader } from '../../../../components/ui/Card';
import { Field, Input } from '../../../../components/ui/Field';
import type { ZkFormSettings, ZkSettingsPatch } from './ZkSettingsParts';

interface MonthStandardsCardProps {
  formSettings: ZkFormSettings;
  onPatch: ZkSettingsPatch;
}

export const MonthStandardsCard: React.FC<MonthStandardsCardProps> = ({ formSettings, onPatch }) => (
  <Card as="section">
    <CardHeader icon={Calendar} title="المعايير العامة لاحتساب أيام وساعات الشهر" />
    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
      <Field
        label="عدد أيام العمل المحسوبة في الشهر (لقسمة الراتب الشهري)"
        hint="المعيار الشائع: 26 يوماً (مع استثناء الجمعة) أو 30 يوماً"
      >
        {({ id, describedBy }) => (
          <Input
            id={id}
            type="number"
            aria-describedby={describedBy}
            value={formSettings.workDaysPerMonth}
            onChange={e => onPatch({ workDaysPerMonth: Number(e.target.value) })}
            className="font-mono font-bold"
          />
        )}
      </Field>
      <Field
        label="ساعات العمل اليومية المعيارية"
        hint="تستخدم لحساب قيمة أجر الساعة للموظف ذو الراتب الشهري أو اليومية"
      >
        {({ id, describedBy }) => (
          <Input
            id={id}
            type="number"
            aria-describedby={describedBy}
            value={formSettings.standardHoursPerDay}
            onChange={e => onPatch({ standardHoursPerDay: Number(e.target.value) })}
            className="font-mono font-bold"
          />
        )}
      </Field>
    </div>
  </Card>
);
