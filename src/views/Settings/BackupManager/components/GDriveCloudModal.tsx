import React from 'react';
import { Key, RefreshCw, Save, UploadCloud } from 'lucide-react';
import { Button } from '../../../../components/ui/Button';
import { Field, Input, Textarea } from '../../../../components/ui/Field';
import { Modal } from '../../../../components/ui/Modal';
import { buttonClasses } from '../../../../components/ui/uiClasses';
import { StatusNote, ToggleBlock } from '../../SettingsParts';
import type { BackupTestResult, GoogleDriveCloudConfig } from '../types';

interface GDriveCloudModalProps {
  isOpen: boolean;
  gDriveConfig: GoogleDriveCloudConfig;
  isTestingGDrive: boolean;
  gDriveTestResult: BackupTestResult | null;
  onChangeConfig: (next: GoogleDriveCloudConfig) => void;
  onUploadJson: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onTestConnection: () => void;
  onSave: () => void;
  onClose: () => void;
}

export const GDriveCloudModal: React.FC<GDriveCloudModalProps> = ({
  isOpen,
  gDriveConfig,
  isTestingGDrive,
  gDriveTestResult,
  onChangeConfig,
  onUploadJson,
  onTestConnection,
  onSave,
  onClose,
}) => {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="الربط السحابي المباشر مع Google Drive (Cloud API)"
      size="lg"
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
      <div className="space-y-4">
        <ToggleBlock
          checked={gDriveConfig.enabled}
          onChange={(checked) => onChangeConfig({ ...gDriveConfig, enabled: checked })}
          title="تفعيل الرفع التلقائي إلى سحابة Google Drive"
          description="يقوم النظام برفع نسخة احتياطية مباشرة لحسابك على Google Drive فور إنشائها."
        />

        <div className="p-4 rounded-control border border-dashed border-border-strong bg-surface-muted text-center">
          <UploadCloud className="w-8 h-8 text-brand-primary mx-auto mb-2" aria-hidden="true" />
          <div className="text-sm font-semibold text-ink mb-1">استيراد بيانات الاعتماد من ملف Google Service Account JSON</div>
          <div className="text-xs text-ink-muted mb-3">
            يمكنك استخراج ملف المفتاح الخاص بحساب الخدمة من Google Cloud Console وتحميله مباشرة هنا.
          </div>
          <label
            className={buttonClasses({
              variant: 'secondary',
              size: 'sm',
              className:
                'cursor-pointer focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-brand-primary',
            })}
          >
            <Key className="w-3.5 h-3.5" aria-hidden="true" />
            اختيار ملف JSON الاعتماد
            <input type="file" accept=".json" className="sr-only" onChange={onUploadJson} />
          </label>
        </div>

        <Field label="بريد حساب الخدمة (Service Account Email)">
          {({ id }) => (
            <Input
              id={id}
              type="text"
              dir="ltr"
              className="font-mono text-xs"
              placeholder="shams-backup@project.iam.gserviceaccount.com"
              value={gDriveConfig.serviceAccountEmail || ''}
              onChange={(e) => onChangeConfig({ ...gDriveConfig, serviceAccountEmail: e.target.value.trim() })}
            />
          )}
        </Field>

        <Field label="المفتاح الخاص (Private Key)">
          {({ id }) => (
            <Textarea
              id={id}
              dir="ltr"
              rows={3}
              className="font-mono text-[11px]"
              placeholder={'-----BEGIN RSA PRIVATE KEY-----\n...\n-----END RSA PRIVATE KEY-----'}
              value={gDriveConfig.serviceAccountKey || ''}
              onChange={(e) => onChangeConfig({ ...gDriveConfig, serviceAccountKey: e.target.value })}
            />
          )}
        </Field>

        <Field
          label="معرّف مجلد Google Drive (اختياري لحفظ النسخ داخل مجلد معين)"
          hint="تنبيه: تأكد من مشاركة المجلد في Google Drive مع بريد حساب الخدمة مع منحه صلاحية (محرر - Editor)."
        >
          {({ id, describedBy }) => (
            <Input
              id={id}
              aria-describedby={describedBy}
              type="text"
              dir="ltr"
              className="font-mono text-xs"
              placeholder="1a2B3c4D5e6F7g8H9..."
              value={gDriveConfig.folderId || ''}
              onChange={(e) => onChangeConfig({ ...gDriveConfig, folderId: e.target.value.trim() })}
            />
          )}
        </Field>

        <div className="space-y-2">
          <Button
            variant="soft"
            size="sm"
            icon={RefreshCw}
            loading={isTestingGDrive}
            disabled={!gDriveConfig.serviceAccountEmail}
            onClick={onTestConnection}
          >
            {isTestingGDrive ? 'جاري فحص الاتصال بجوجل درايف...' : 'فحص واختبار الاتصال بالسحابة'}
          </Button>
          {gDriveTestResult && (
            <StatusNote type={gDriveTestResult.success ? 'success' : 'error'}>{gDriveTestResult.text}</StatusNote>
          )}
        </div>
      </div>
    </Modal>
  );
};
