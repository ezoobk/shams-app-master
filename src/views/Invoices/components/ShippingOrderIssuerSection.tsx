import React from 'react';
import { UserCheck } from 'lucide-react';
import type { ShippingOrder, AppUser } from '../types';
import { Field, Input, Select } from '../../../components/ui/Field';
import { Badge } from '../../../components/ui/Badge';

export interface ShippingOrderIssuerSectionProps {
  editingShippingOrder: ShippingOrder;
  setEditingShippingOrder: React.Dispatch<React.SetStateAction<ShippingOrder | null>>;
  users: AppUser[];
}

export const ShippingOrderIssuerSection: React.FC<ShippingOrderIssuerSectionProps> = ({
  editingShippingOrder,
  setEditingShippingOrder,
  users,
}) => {
  const issuer = editingShippingOrder.issuedBy;

  return (
    <section className="md:col-span-2 bg-surface-card p-4 rounded-control border border-border-subtle space-y-3">
      <div className="flex flex-col sm:flex-row justify-between sm:items-end gap-3">
        <h3 className="text-sm font-bold text-ink flex items-center gap-1.5">
          <UserCheck className="w-4 h-4 text-brand-ink" aria-hidden="true" /> المسؤول عن اعتماد أمر النقل
        </h3>
        {users && users.length > 0 && (
          <Select
            aria-label="اختيار المعتمد من المستخدمين"
            value={issuer?.id || ''}
            onChange={(e) => {
              const u = users.find((usr) => usr.id === e.target.value);
              if (u) {
                setEditingShippingOrder({
                  ...editingShippingOrder,
                  issuedBy: {
                    id: u.id,
                    name: u.displayName || u.username || '',
                    jobTitle: u.jobTitle || 'مسؤول الحركة والتسليم',
                    signature: u.signature || '',
                    stamp: u.stamp || '',
                  },
                });
              }
            }}
            className="w-full sm:w-72"
          >
            <option value="">-- اختر المستخدم المعتمد --</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.displayName || u.username} ({u.jobTitle || 'بدون صفة'})
              </option>
            ))}
          </Select>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <Field label="اسم المعتمد">
          {({ id }) => (
            <Input
              id={id}
              type="text"
              value={issuer?.name || ''}
              onChange={(e) =>
                setEditingShippingOrder({
                  ...editingShippingOrder,
                  issuedBy: { ...(issuer || {}), name: e.target.value },
                })
              }
              placeholder="اسم المعتمد"
            />
          )}
        </Field>
        <Field label="الصفة / المسمى الوظيفي">
          {({ id }) => (
            <Input
              id={id}
              type="text"
              value={issuer?.jobTitle || ''}
              onChange={(e) =>
                setEditingShippingOrder({
                  ...editingShippingOrder,
                  issuedBy: { ...(issuer || {}), jobTitle: e.target.value },
                })
              }
              placeholder="مثال: مسؤول الحركة والتسليم"
            />
          )}
        </Field>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-border-subtle text-xs text-ink-muted">
        <div className="flex flex-wrap items-center gap-2">
          <span>التوقيع الرقمي:</span>
          <Badge tone={issuer?.signature ? 'success' : 'neutral'}>{issuer?.signature ? 'متوفر' : 'غير متوفر'}</Badge>
          <span className="ms-2">الختم الرسمي:</span>
          <Badge tone={issuer?.stamp ? 'success' : 'neutral'}>{issuer?.stamp ? 'متوفر' : 'غير متوفر'}</Badge>
        </div>
        {(issuer?.signature || issuer?.stamp) && (
          <div className="flex items-center gap-2">
            {issuer?.signature && (
              <img
                src={issuer.signature}
                alt="توقيع"
                className="h-6 max-w-[64px] object-contain border border-border-subtle rounded bg-white"
              />
            )}
            {issuer?.stamp && (
              <img
                src={issuer.stamp}
                alt="ختم"
                className="h-6 max-w-[64px] object-contain border border-border-subtle rounded bg-white"
              />
            )}
          </div>
        )}
      </div>
    </section>
  );
};
