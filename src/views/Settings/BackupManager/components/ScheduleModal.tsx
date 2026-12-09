import React from 'react';
import { Save } from 'lucide-react';
import { Button } from '../../../../components/ui/Button';
import { Field, Input, Select } from '../../../../components/ui/Field';
import { Modal } from '../../../../components/ui/Modal';
import { ToggleBlock } from '../../SettingsParts';
import type { BackupConfig } from '../types';

interface ScheduleModalProps {
  isOpen: boolean;
  config: BackupConfig;
  onChangeConfig: (next: BackupConfig) => void;
  onSave: () => void;
  onClose: () => void;
}

export const ScheduleModal: React.FC<ScheduleModalProps> = ({
  isOpen,
  config,
  onChangeConfig,
  onSave,
  onClose,
}) => {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="إعدادات النسخ الاحتياطي التلقائي (مرتان يومياً)"
      size="md"
      closeOnBackdrop={false}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button icon={Save} onClick={onSave}>
            حفظ التعديلات
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <ToggleBlock
          checked={config.autoBackupEnabled}
          onChange={(checked) => onChangeConfig({ ...config, autoBackupEnabled: checked })}
          title="تفعيل النسخ الاحتياطي التلقائي مرتين يومياً"
          description="يقوم النظام تلقائياً بأخذ نسختين يومياً وتكرارها في كافة المسارات المفعلة."
        />

        <Field label="موعد النسخة الأولى" hint="الافتراضي: 12:00 ظهراً - منتصف الدوام">
          {({ id, describedBy }) => (
            <Input
              id={id}
              aria-describedby={describedBy}
              type="time"
              className="font-mono font-bold tabular-nums"
              value={config.time1 || '12:00'}
              onChange={(e) => onChangeConfig({ ...config, time1: e.target.value })}
            />
          )}
        </Field>

        <Field label="موعد النسخة الثانية" hint="الافتراضي: 18:00 مساءً - نهاية الدوام">
          {({ id, describedBy }) => (
            <Input
              id={id}
              aria-describedby={describedBy}
              type="time"
              className="font-mono font-bold tabular-nums"
              value={config.time2 || '18:00'}
              onChange={(e) => onChangeConfig({ ...config, time2: e.target.value })}
            />
          )}
        </Field>

        <Field
          label="الحد الأقصى للاحتفاظ بالنسخ التلقائية القديمة في كل مسار"
          hint="يقوم النظام بحذف النسخ التلقائية الأقدم تلقائياً لتوفير مساحة التخزين على القرص."
        >
          {({ id, describedBy }) => (
            <Select
              id={id}
              aria-describedby={describedBy}
              value={config.maxBackupsToKeep || 60}
              onChange={(e) => onChangeConfig({ ...config, maxBackupsToKeep: Number(e.target.value) })}
            >
              <option value={30}>30 نسخة (حوالي 15 يوماً)</option>
              <option value={60}>60 نسخة (حوالي 30 يوماً - شهر كامل) [موصى به]</option>
              <option value={90}>90 نسخة (حوالي 45 يوماً)</option>
              <option value={120}>120 نسخة (حوالي 60 يوماً - شهران)</option>
            </Select>
          )}
        </Field>
      </div>
    </Modal>
  );
};
