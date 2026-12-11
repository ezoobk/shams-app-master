import React from 'react';
import { AlertTriangle, Check, FileSignature } from 'lucide-react';
import { Badge } from '../../../../components/ui/Badge';
import { Select } from '../../../../components/ui/Field';
import type { User } from '../../../../context/AuthContext';
import type { InvoiceCreator } from '../../../../types';

export interface InvoiceCreatorSignoffCardProps {
  createdBy?: InvoiceCreator;
  currentUserId?: string;
  users: User[];
  onSelectUser: (user: User) => void;
}

export const InvoiceCreatorSignoffCard: React.FC<InvoiceCreatorSignoffCardProps> = ({
  createdBy,
  currentUserId,
  users,
  onSelectUser,
}) => {
  return (
    <div className="rounded-control border border-border-subtle bg-surface-muted p-4">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <div className="flex items-start gap-2.5 min-w-0">
          <FileSignature className="w-5 h-5 mt-0.5 text-brand-primary shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <label htmlFor="invoice-signoff-user" className="text-sm font-bold text-ink">
              المسؤول عن اعتماد وتوقيع الفاتورة
            </label>
            <p className="text-xs text-ink-muted mt-0.5">
              يظهر الاسم الظاهر والصفة والتوقيع والختم في أسفل الفاتورة المطبوعة / PDF مباشرة
            </p>
          </div>
        </div>
        <Select
          id="invoice-signoff-user"
          value={createdBy?.id || currentUserId || 'admin-root'}
          onChange={(e) => {
            const u = users.find((x) => x.id === e.target.value);
            if (u) onSelectUser(u);
          }}
          className="w-full sm:w-64 font-semibold"
        >
          {users.map((u) => (
            <option key={u.id} value={u.id}>
              {u.displayName} {u.jobTitle ? `(${u.jobTitle})` : ''}
            </option>
          ))}
        </Select>
      </div>

      {createdBy && (
        <div className="mt-3 pt-3 border-t border-border-subtle flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-ink-muted">
          <span>
            المعتمد: <strong className="text-ink">{createdBy.name}</strong>
          </span>
          {createdBy.jobTitle && (
            <span>
              الصفة: <strong className="text-ink">{createdBy.jobTitle}</strong>
            </span>
          )}
          {createdBy.signature ? (
            <Badge tone="success">
              <Check className="w-3.5 h-3.5" aria-hidden="true" /> التوقيع جاهز
            </Badge>
          ) : (
            <Badge tone="warning" className="whitespace-normal! rounded-control!">
              <AlertTriangle className="w-3.5 h-3.5" aria-hidden="true" /> بدون صورة توقيع (يمكن إضافتها من إدارة
              المستخدمين)
            </Badge>
          )}
          {createdBy.stamp ? (
            <Badge tone="success">
              <Check className="w-3.5 h-3.5" aria-hidden="true" /> الختم جاهز
            </Badge>
          ) : (
            <Badge tone="neutral">بدون ختم</Badge>
          )}
        </div>
      )}
    </div>
  );
};
