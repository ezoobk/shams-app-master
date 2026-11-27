import React from 'react';
import { Check, FileSignature } from 'lucide-react';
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
    <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 mb-6">
      <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center font-bold shrink-0">
            <FileSignature className="w-5 h-5" />
          </div>
          <div>
            <div className="text-sm font-bold text-slate-800">المسؤول عن اعتماد وتوقيع الفاتورة</div>
            <div className="text-xs text-slate-500">
              يظهر الاسم الظاهر والصفة والتوقيع والختم في أسفل الفاتورة المطبوعة / PDF مباشرة
            </div>
          </div>
        </div>
        <div className="w-full sm:w-auto">
          <select
            value={createdBy?.id || currentUserId || 'admin-root'}
            onChange={(e) => {
              const u = users.find((x) => x.id === e.target.value);
              if (u) onSelectUser(u);
            }}
            className="w-full sm:w-auto p-2.5 border border-slate-300 rounded-lg text-sm font-bold bg-white outline-none focus:border-blue-500 shadow-xs"
          >
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.displayName} {u.jobTitle ? `(${u.jobTitle})` : ''}
              </option>
            ))}
          </select>
        </div>
      </div>

      {createdBy && (
        <div className="mt-3 pt-3 border-t border-slate-200/80 flex flex-wrap items-center gap-4 text-xs text-slate-600">
          <span>
            المعتمد: <strong className="text-slate-800">{createdBy.name}</strong>
          </span>
          {createdBy.jobTitle && (
            <span>
              الصفة: <strong className="text-slate-800">{createdBy.jobTitle}</strong>
            </span>
          )}
          <span>
            {createdBy.signature ? (
              <span className="text-emerald-700 font-bold inline-flex items-center gap-1">
                <Check className="w-3.5 h-3.5" /> التوقيع جاهز
              </span>
            ) : (
              <span className="text-amber-700 font-medium">
                ⚠ بدون صورة توقيع (يمكن إضافتها من إدارة المستخدمين)
              </span>
            )}
          </span>
          <span>
            {createdBy.stamp ? (
              <span className="text-indigo-700 font-bold inline-flex items-center gap-1">
                <Check className="w-3.5 h-3.5" /> الختم جاهز
              </span>
            ) : (
              <span className="text-slate-400">بدون ختم</span>
            )}
          </span>
        </div>
      )}
    </div>
  );
};
