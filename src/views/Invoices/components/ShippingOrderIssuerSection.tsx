import React from 'react';
import { UserCheck } from 'lucide-react';
import type { ShippingOrder, AppUser } from '../types';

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
  return (
    <div className="md:col-span-2 bg-white p-3.5 rounded-lg border border-slate-200 space-y-3">
      <div className="flex flex-col sm:flex-row justify-between sm:items-center gap-2 border-b border-slate-100 pb-2">
        <label className="text-xs font-bold text-slate-700 flex items-center gap-1.5">
          <UserCheck className="w-4 h-4 text-emerald-600" /> المسؤول عن اعتماد أمر النقل
        </label>
        {users && users.length > 0 && (
          <div className="flex items-center gap-2">
            <span className="text-[11px] text-slate-500 font-medium">اختيار من المستخدمين:</span>
            <select
              value={editingShippingOrder.issuedBy?.id || ''}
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
              className="text-xs p-1 border border-slate-300 rounded bg-slate-50 outline-none focus:border-indigo-500 font-semibold text-slate-700"
            >
              <option value="">-- اختر المستخدم المعتمد --</option>
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.displayName || u.username} ({u.jobTitle || 'بدون صفة'})
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <span className="block text-[11px] font-bold text-slate-500 mb-1">اسم المعتمد</span>
          <input
            type="text"
            value={editingShippingOrder.issuedBy?.name || ''}
            onChange={(e) =>
              setEditingShippingOrder({
                ...editingShippingOrder,
                issuedBy: { ...(editingShippingOrder.issuedBy || {}), name: e.target.value },
              })
            }
            placeholder="اسم المعتمد"
            className="w-full p-2 border border-slate-200 rounded text-xs font-bold text-slate-800 outline-none focus:border-indigo-500"
          />
        </div>
        <div>
          <span className="block text-[11px] font-bold text-slate-500 mb-1">الصفة / المسمى الوظيفي</span>
          <input
            type="text"
            value={editingShippingOrder.issuedBy?.jobTitle || ''}
            onChange={(e) =>
              setEditingShippingOrder({
                ...editingShippingOrder,
                issuedBy: { ...(editingShippingOrder.issuedBy || {}), jobTitle: e.target.value },
              })
            }
            placeholder="مثال: مسؤول الحركة والتسليم"
            className="w-full p-2 border border-slate-200 rounded text-xs font-semibold text-slate-800 outline-none focus:border-indigo-500"
          />
        </div>
      </div>

      <div className="flex items-center justify-between pt-1 border-t border-slate-100 text-[11px] text-slate-500">
        <div className="flex items-center gap-3">
          <span>
            التوقيع الرقمي:{' '}
            {editingShippingOrder.issuedBy?.signature ? (
              <strong className="text-emerald-600 font-bold">متوفر</strong>
            ) : (
              <span className="text-slate-400">غير متوفر</span>
            )}
          </span>
          <span>
            الختم الرسمي:{' '}
            {editingShippingOrder.issuedBy?.stamp ? (
              <strong className="text-blue-600 font-bold">متوفر</strong>
            ) : (
              <span className="text-slate-400">غير متوفر</span>
            )}
          </span>
        </div>
        {(editingShippingOrder.issuedBy?.signature || editingShippingOrder.issuedBy?.stamp) && (
          <div className="flex items-center gap-2">
            {editingShippingOrder.issuedBy?.signature && (
              <img
                src={editingShippingOrder.issuedBy.signature}
                alt="توقيع"
                className="h-5 max-w-[60px] object-contain border border-slate-200 rounded bg-white"
              />
            )}
            {editingShippingOrder.issuedBy?.stamp && (
              <img
                src={editingShippingOrder.issuedBy.stamp}
                alt="ختم"
                className="h-5 max-w-[60px] object-contain border border-slate-200 rounded bg-white"
              />
            )}
          </div>
        )}
      </div>
    </div>
  );
};
