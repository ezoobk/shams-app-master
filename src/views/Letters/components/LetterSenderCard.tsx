import React from 'react';
import { Check, UserCheck } from 'lucide-react';
import type { User } from '../../../context/AuthContext';
import type { LetterFormState } from '../types';
import { Badge } from '../../../components/ui/Badge';
import { Field, Input, Select } from '../../../components/ui/Field';

interface LetterSenderCardProps {
  letterForm: LetterFormState;
  setLetterForm: React.Dispatch<React.SetStateAction<LetterFormState>>;
  users: User[];
}

/** Displays signatory selection and digital signature/stamp verification badge inside the letter editor. */
export const LetterSenderCard: React.FC<LetterSenderCardProps> = ({ letterForm, setLetterForm, users }) => {
  const assetStatus = (label: string, present: boolean, missingText: string) => (
    <div className="flex items-center gap-1.5">
      <span className="font-bold text-ink-muted">{label}:</span>
      {present ? (
        <Badge tone="success">
          <Check className="w-3.5 h-3.5" aria-hidden="true" /> مرفق ومعتمد
        </Badge>
      ) : (
        <span className="text-ink-muted">{missingText}</span>
      )}
    </div>
  );
  const assetPreview = (src: string, label: string) => (
    <div className="flex items-center gap-1 bg-surface-card p-1 rounded-control border border-border-subtle">
      <img src={src} alt={label} className="h-6 max-w-[80px] object-contain" />
      <span className="text-xs text-ink-muted">{label}</span>
    </div>
  );

  return (
    <section className="md:col-span-2 bg-surface-muted rounded-card p-4 space-y-4">
      <div className="flex flex-col sm:flex-row justify-between sm:items-end gap-3 border-b border-border-subtle pb-3">
        <h3 className="flex items-center gap-2 font-bold text-ink text-sm">
          <UserCheck className="w-4 h-4 text-brand-ink" aria-hidden="true" />
          المسؤول عن توقيع واعتماد الرسالة (المرسل)
        </h3>
        {users.length > 0 && (
          <Field label="اختيار من المستخدمين">
            {({ id }) => (
              <Select
                id={id}
                className="sm:w-64"
                value={letterForm.senderUserId || ''}
                onChange={(e) => {
                  const uId = e.target.value;
                  if (!uId) {
                    setLetterForm((prev) => ({ ...prev, senderUserId: '' }));
                    return;
                  }
                  const selected = users.find((u) => u.id === uId);
                  if (selected) {
                    setLetterForm((prev) => ({
                      ...prev,
                      senderUserId: selected.id,
                      senderName: selected.displayName || selected.username,
                      senderTitle: selected.jobTitle || 'المدير العام',
                      senderSignature: selected.signature || '',
                      senderStamp: selected.stamp || '',
                    }));
                  }
                }}
              >
                <option value="">-- إدخال مخصص --</option>
                {users.map((u) => (
                  <option key={u.id} value={u.id}>
                    {u.displayName || u.username} ({u.jobTitle || 'بدون صفة'})
                  </option>
                ))}
              </Select>
            )}
          </Field>
        )}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <Field label="اسم المرسل / الموقّع" required>
          {({ id }) => (
            <Input
              id={id}
              type="text"
              placeholder="مثال: م. أحمد محمد"
              value={letterForm.senderName}
              onChange={(e) => setLetterForm((prev) => ({ ...prev, senderName: e.target.value }))}
            />
          )}
        </Field>
        <Field label="صفة المرسل (المسمى الوظيفي)" required>
          {({ id }) => (
            <Input
              id={id}
              type="text"
              placeholder="مثال: المدير العام / مدير المبيعات"
              value={letterForm.senderTitle}
              onChange={(e) => setLetterForm((prev) => ({ ...prev, senderTitle: e.target.value }))}
            />
          )}
        </Field>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-border-subtle text-xs">
        <div className="flex items-center gap-4 flex-wrap">
          {assetStatus('التوقيع الرقمي', Boolean(letterForm.senderSignature), 'غير متوفر (سيترك فراغ للتوقيع اليدوي)')}
          {assetStatus('الختم الرسمي', Boolean(letterForm.senderStamp), 'غير متوفر (سيتم الختم يدوياً)')}
        </div>
        {(letterForm.senderSignature || letterForm.senderStamp) && (
          <div className="flex items-center gap-3">
            {letterForm.senderSignature && assetPreview(letterForm.senderSignature, 'توقيع')}
            {letterForm.senderStamp && assetPreview(letterForm.senderStamp, 'ختم')}
          </div>
        )}
      </div>
    </section>
  );
};
