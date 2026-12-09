import React from 'react';
import { Check, Save } from 'lucide-react';
import { Button } from '../../../../components/ui/Button';
import { Field, Input, Select } from '../../../../components/ui/Field';
import { Modal } from '../../../../components/ui/Modal';
import { StatusNote } from '../../SettingsParts';
import type { BackupDestination, BackupTestResult } from '../types';

interface DestinationModalProps {
  isOpen: boolean;
  editingDest: Partial<BackupDestination>;
  testingDestPath: string | null;
  destTestResult: BackupTestResult | null;
  onChangeDest: (next: Partial<BackupDestination>) => void;
  onTestDestination: (path: string) => void;
  onSave: () => void;
  onClose: () => void;
}

export const DestinationModal: React.FC<DestinationModalProps> = ({
  isOpen,
  editingDest,
  testingDestPath,
  destTestResult,
  onChangeDest,
  onTestDestination,
  onSave,
  onClose,
}) => {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="إضافة مسار حفظ إضافي للنسخ الاحتياطي"
      size="md"
      closeOnBackdrop={false}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button icon={Save} onClick={onSave}>
            حفظ المسار
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Field label="اسم المسار التوضيحي" required>
          {({ id }) => (
            <Input
              id={id}
              type="text"
              placeholder="مثال: فلاش ديسك خارجي E:\ أو مجلد Google Drive"
              value={editingDest.name || ''}
              onChange={(e) => onChangeDest({ ...editingDest, name: e.target.value })}
            />
          )}
        </Field>

        <Field label="نوع المسار">
          {({ id }) => (
            <Select
              id={id}
              value={editingDest.type || 'local'}
              onChange={(e) => onChangeDest({ ...editingDest, type: e.target.value as BackupDestination['type'] })}
            >
              <option value="local">قرص محلي ثانوي (مثل D:\Backups)</option>
              <option value="gdrive_folder">مجلد Google Drive للمزامنة السحابية (G:\My Drive)</option>
              <option value="external">فلاش ميموري / هارد ديسك خارجي (USB)</option>
              <option value="network">مجلد شبكة مشترك (NAS / Shared Network Folder)</option>
            </Select>
          )}
        </Field>

        <Field label="مسار المجلد على الجهاز" required>
          {({ id }) => (
            <Input
              id={id}
              type="text"
              dir="ltr"
              className="font-mono text-xs"
              placeholder="E:\ShamsBackups أو G:\My Drive\ShamsBackups"
              value={editingDest.path || ''}
              onChange={(e) => onChangeDest({ ...editingDest, path: e.target.value })}
            />
          )}
        </Field>

        <div className="space-y-2">
          <Button
            variant="soft"
            size="sm"
            icon={Check}
            loading={!!testingDestPath}
            disabled={!editingDest.path}
            onClick={() => onTestDestination(editingDest.path || '')}
          >
            {testingDestPath ? 'جاري فحص المسار...' : 'فحص توفر المسار وصلاحية الكتابة'}
          </Button>
          {destTestResult && (
            <StatusNote type={destTestResult.success ? 'success' : 'error'}>{destTestResult.text}</StatusNote>
          )}
        </div>
      </div>
    </Modal>
  );
};
