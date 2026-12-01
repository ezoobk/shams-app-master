import React from 'react';
import { Crown, Edit, FileSignature, Lock, Stamp, Trash2 } from 'lucide-react';
import type { User } from '../../../../context/AuthContext';

interface UsersTableProps {
  users: User[];
  currentUser: User | null;
  canManage: boolean;
  isReadOnly: boolean;
  onEdit: (u: User) => void;
  onDelete: (u: User) => void;
}

/** Desktop table listing tenant users, owner badges, signature/stamp status, and role actions. */
export const UsersTable: React.FC<UsersTableProps> = ({
  users,
  currentUser,
  canManage,
  isReadOnly,
  onEdit,
  onDelete,
}) => {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-start text-sm">
        <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
          <tr>
            <th className="p-4">الاسم والصفة</th>
            <th className="p-4">اسم المستخدم</th>
            <th className="p-4 text-center">الدور</th>
            <th className="p-4 text-center">التوقيع والختم</th>
            <th className="p-4">إحصائية الصلاحيات</th>
            <th className="p-4 text-center">الإجراءات</th>
          </tr>
        </thead>
        <tbody>
          {users.map((u) => {
            const legacyPages = u.allowedPages || [];
            const perms = u.permissions || {};
            const pageCount =
              Object.keys(perms).filter((k) => perms[k].length > 0).length || legacyPages.length;
            return (
              <tr
                key={u.id}
                className={`border-b border-slate-100 hover:bg-slate-50 transition-colors ${
                  u.id === currentUser?.id ? 'bg-blue-50/30' : ''
                }`}
              >
                <td className="p-4">
                  <div className="font-bold text-slate-800 flex flex-wrap items-center gap-2">
                    <span>{u.displayName}</span>
                    {u.isOwner && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-amber-800 bg-amber-100 border border-amber-300 px-2 py-0.5 rounded-full font-bold">
                        <Crown className="w-3 h-3 text-amber-600" /> المالك الأساسي
                      </span>
                    )}
                    {u.id === currentUser?.id && (
                      <span className="text-xs text-blue-600 bg-blue-100 px-2 py-0.5 rounded-full font-bold">
                        أنت
                      </span>
                    )}
                  </div>
                  {u.jobTitle && (
                    <div className="text-xs text-slate-500 font-medium mt-0.5">{u.jobTitle}</div>
                  )}
                </td>
                <td className="p-4 font-mono text-slate-600" dir="ltr">
                  {u.username}
                </td>
                <td className="p-4 text-center">
                  <span
                    className={`px-3 py-1 rounded-full text-xs font-bold ${
                      u.role === 'admin'
                        ? 'bg-indigo-100 text-indigo-700'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    {u.role === 'admin' ? '🛡 مدير' : 'مستخدم'}
                  </span>
                </td>
                <td className="p-4 text-center">
                  <div className="flex flex-col sm:flex-row items-center justify-center gap-1.5">
                    {u.signature ? (
                      <span
                        className="inline-flex items-center gap-1 text-[11px] bg-blue-50 text-blue-700 px-2 py-0.5 rounded-md border border-blue-200 font-bold"
                        title="التوقيع الرقمي مسجل"
                      >
                        <FileSignature className="w-3 h-3 text-blue-600" /> توقيع
                      </span>
                    ) : (
                      <span className="text-[11px] text-slate-400">بلا توقيع</span>
                    )}
                    {u.stamp ? (
                      <span
                        className="inline-flex items-center gap-1 text-[11px] bg-indigo-50 text-indigo-700 px-2 py-0.5 rounded-md border border-indigo-200 font-bold"
                        title="الختم الرقمي مسجل"
                      >
                        <Stamp className="w-3 h-3 text-indigo-600" /> ختم
                      </span>
                    ) : (
                      <span className="text-[11px] text-slate-400">بلا ختم</span>
                    )}
                  </div>
                </td>
                <td className="p-4 text-slate-500 font-medium tabular-nums">
                  {u.role === 'admin'
                    ? 'كافة الصلاحيات (تحكم كامل)'
                    : `مصرح له بـ ${pageCount} أقسام`}
                </td>
                <td className="p-4 text-center">
                  {canManage || u.id === currentUser?.id ? (
                    <div className="flex gap-2 justify-center">
                      <button
                        onClick={() => onEdit(u)}
                        className="text-blue-500 hover:bg-blue-50 p-2 rounded transition-colors"
                        title="تعديل"
                      >
                        <Edit className="w-4 h-4" />
                      </button>
                      {canManage &&
                        (u.isOwner || u.id === 'admin-root' ? (
                          <span
                            className="text-amber-500 p-2 rounded cursor-not-allowed"
                            title="المالك الأساسي محمي من الحذف"
                          >
                            <Lock className="w-4 h-4" />
                          </span>
                        ) : (
                          u.id !== currentUser?.id && (
                            <button
                              disabled={isReadOnly}
                              onClick={() => onDelete(u)}
                              className="text-red-500 hover:bg-red-50 disabled:opacity-40 p-2 rounded transition-colors"
                              title="حذف"
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          )
                        ))}
                    </div>
                  ) : (
                    <span className="text-xs text-slate-400 font-medium">عرض فقط</span>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
};
