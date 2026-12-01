import React from 'react';
import { Crown, Edit, FileSignature, Lock, Stamp, Trash2 } from 'lucide-react';
import type { User } from '../../../../context/AuthContext';

interface UsersCardsGridProps {
  users: User[];
  currentUser: User | null;
  canManage: boolean;
  isReadOnly: boolean;
  onEdit: (u: User) => void;
  onDelete: (u: User) => void;
}

/** Mobile-friendly card grid displaying user accounts, roles, digital stamps, and protected owner actions. */
export const UsersCardsGrid: React.FC<UsersCardsGridProps> = ({
  users,
  currentUser,
  canManage,
  isReadOnly,
  onEdit,
  onDelete,
}) => {
  return (
    <div className="p-3 sm:p-4 grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 bg-slate-50/50">
      {users.map((u) => {
        const legacyPages = u.allowedPages || [];
        const perms = u.permissions || {};
        const pageCount =
          Object.keys(perms).filter((k) => perms[k].length > 0).length || legacyPages.length;
        const isCurrent = u.id === currentUser?.id;
        const isProtected = u.isOwner || u.id === 'admin-root';

        return (
          <div
            key={u.id}
            className={`bg-white p-4 rounded-xl border shadow-sm hover:shadow-md transition-shadow flex flex-col justify-between gap-3 ${
              isCurrent ? 'border-blue-300 bg-blue-50/20' : 'border-slate-200'
            }`}
          >
            <div className="space-y-3 min-w-0">
              <div className="flex flex-wrap items-start justify-between gap-2 pb-2.5 border-b border-slate-100">
                <div className="min-w-0 flex-1">
                  <div className="font-bold text-slate-800 text-base flex flex-wrap items-center gap-1.5">
                    <span className="break-words">{u.displayName}</span>
                    {u.isOwner && (
                      <span className="inline-flex items-center gap-1 text-[11px] text-amber-800 bg-amber-100 border border-amber-300 px-2 py-0.5 rounded-full font-bold">
                        <Crown className="w-3 h-3 text-amber-600" /> المالك الأساسي
                      </span>
                    )}
                    {isCurrent && (
                      <span className="text-[11px] text-blue-600 bg-blue-100 px-2 py-0.5 rounded-full font-bold">
                        أنت
                      </span>
                    )}
                  </div>
                  {u.jobTitle && (
                    <div className="text-xs text-slate-500 font-medium mt-0.5 break-words">
                      {u.jobTitle}
                    </div>
                  )}
                </div>

                <span
                  className={`px-2.5 py-1 rounded-full text-xs font-bold shrink-0 ${
                    u.role === 'admin'
                      ? 'bg-indigo-100 text-indigo-700'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {u.role === 'admin' ? '🛡 مدير' : 'مستخدم'}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs bg-slate-50 p-2.5 rounded-lg border border-slate-100">
                <div className="flex items-center justify-between sm:block">
                  <span className="text-slate-400 font-bold block text-[10px]">اسم المستخدم</span>
                  <span className="font-mono font-semibold text-slate-700 break-all" dir="ltr">
                    {u.username}
                  </span>
                </div>
                <div className="flex items-center justify-between sm:block">
                  <span className="text-slate-400 font-bold block text-[10px]">الصلاحيات</span>
                  <span className="font-semibold text-slate-700 tabular-nums">
                    {u.role === 'admin' ? 'كافة الصلاحيات' : `${pageCount} أقسام`}
                  </span>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {u.signature ? (
                  <span className="inline-flex items-center gap-1 text-[11px] bg-blue-50 text-blue-700 px-2 py-1 rounded-md border border-blue-200 font-bold">
                    <FileSignature className="w-3.5 h-3.5 text-blue-600" /> توقيع مسجل
                  </span>
                ) : (
                  <span className="text-[11px] text-slate-400 bg-slate-50 px-2 py-1 rounded-md border border-slate-100">
                    بلا توقيع
                  </span>
                )}
                {u.stamp ? (
                  <span className="inline-flex items-center gap-1 text-[11px] bg-indigo-50 text-indigo-700 px-2 py-1 rounded-md border border-indigo-200 font-bold">
                    <Stamp className="w-3.5 h-3.5 text-indigo-600" /> ختم مسجل
                  </span>
                ) : (
                  <span className="text-[11px] text-slate-400 bg-slate-50 px-2 py-1 rounded-md border border-slate-100">
                    بلا ختم
                  </span>
                )}
              </div>
            </div>

            <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center justify-end gap-2">
              {canManage || isCurrent ? (
                <>
                  <button
                    onClick={() => onEdit(u)}
                    className="flex-1 min-h-[38px] text-blue-600 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 rounded-lg font-bold text-xs flex items-center justify-center gap-1.5 transition-colors"
                    title="تعديل"
                  >
                    <Edit className="w-4 h-4" /> تعديل
                  </button>
                  {canManage &&
                    (isProtected ? (
                      <span
                        className="min-h-[38px] min-w-[38px] flex items-center justify-center text-amber-600 bg-amber-50 rounded-lg cursor-not-allowed"
                        title="المالك الأساسي محمي من الحذف"
                      >
                        <Lock className="w-4 h-4" />
                      </span>
                    ) : (
                      !isCurrent && (
                        <button
                          disabled={isReadOnly}
                          onClick={() => onDelete(u)}
                          className="min-h-[38px] min-w-[38px] flex items-center justify-center text-red-500 bg-red-50 hover:bg-red-100 disabled:opacity-40 rounded-lg transition-colors"
                          title="حذف"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      )
                    ))}
                </>
              ) : (
                <span className="text-xs text-slate-400 font-medium py-1">عرض فقط</span>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
};
