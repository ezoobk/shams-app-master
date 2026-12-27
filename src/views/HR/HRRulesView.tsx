import React, { useState } from 'react';
import { Check, Save, SlidersHorizontal } from 'lucide-react';
import { Button } from '../../components/ui/Button';
import { PageHeader } from '../../components/ui/PageHeader';
import { useAuth } from '../../context/AuthContext';
import { useHR } from '../../context/HRContext';
import type { HRSettings } from '../../types';
import { MissingPunchRuleCard } from './ZKSettings/components/MissingPunchRuleCard';
import { MonthStandardsCard } from './ZKSettings/components/MonthStandardsCard';
import { OvertimeRulesCard } from './ZKSettings/components/OvertimeRulesCard';

/** The company's general attendance rules: overtime, missing punches and month standards. */
export const HRRulesView: React.FC = () => {
  const { hrSettings, setHrSettings } = useHR();
  const { hasPermission } = useAuth();
  // Only what was changed here is written over the saved settings.
  const [changes, setChanges] = useState<Partial<HRSettings>>({});
  const [saved, setSaved] = useState(false);
  const formSettings = { ...hrSettings, ...changes };
  const onPatch = (patch: Partial<HRSettings>) => setChanges((prev) => ({ ...prev, ...patch }));

  const handleSave = async () => {
    await setHrSettings({ ...hrSettings, ...changes });
    setChanges({});
    setSaved(true);
    setTimeout(() => setSaved(false), 3000);
  };

  const saveButton = hasPermission('hr', 'edit') && (
    <Button icon={saved ? Check : Save} onClick={() => void handleSave()}>
      {saved ? 'تم الحفظ!' : 'حفظ القواعد'}
    </Button>
  );

  return (
    <div className="mx-auto max-w-4xl space-y-4">
      <PageHeader
        title="قواعد الدوام والعمل الإضافي"
        subtitle="القواعد العامة لاحتساب الإضافي والبصمة الناقصة ومعايير الشهر"
        icon={SlidersHorizontal}
        actions={saveButton}
      />
      <OvertimeRulesCard formSettings={formSettings} onPatch={onPatch} />
      <MissingPunchRuleCard formSettings={formSettings} onPatch={onPatch} />
      <MonthStandardsCard formSettings={formSettings} onPatch={onPatch} />
      <div className="flex justify-end">{saveButton}</div>
    </div>
  );
};
