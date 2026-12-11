import React from 'react';
import type { User } from '../../../../context/AuthContext';
import { userPageCount } from '../utils/userHelpers';
import { RoleBadge, SignStampBadges, UserIdentity, UserRowActions } from './UsersParts';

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
}) => (
  <div className="overflow-x-auto">
    <table className="w-full text-start text-sm">
      <thead className="whitespace-nowrap border-b border-border-subtle bg-surface-muted text-xs font-semibold text-ink-muted">
        <tr>
          <th scope="col" className="px-4 py-3 text-start">
            الاسم والصفة
          </th>
          <th scope="col" className="px-4 py-3 text-start">
            اسم المستخدم
          </th>
          <th scope="col" className="px-4 py-3 text-center">
            الدور
          </th>
          <th scope="col" className="px-4 py-3 text-start">
            التوقيع والختم
          </th>
          <th scope="col" className="px-4 py-3 text-start">
            الصلاحيات
          </th>
          <th scope="col" className="px-4 py-3 text-center">
            الإجراءات
          </th>
        </tr>
      </thead>
      <tbody className="divide-y divide-border-subtle">
        {users.map((u) => {
          const isCurrent = u.id === currentUser?.id;
          return (
            <tr
              key={u.id}
              className={`transition-colors hover:bg-surface-muted ${isCurrent ? 'bg-brand-soft/40' : ''}`}
            >
              <td className="px-4 py-3">
                <UserIdentity user={u} isCurrent={isCurrent} />
              </td>
              <td className="px-4 py-3">
                <span dir="ltr" className="font-mono text-ink-muted">
                  {u.username}
                </span>
              </td>
              <td className="px-4 py-3 text-center">
                <RoleBadge role={u.role} />
              </td>
              <td className="px-4 py-3">
                <SignStampBadges user={u} />
              </td>
              <td className="whitespace-nowrap px-4 py-3 text-xs text-ink-muted tabular-nums">
                {u.role === 'admin' ? 'كافة الصلاحيات (تحكم كامل)' : `مصرح له بـ ${userPageCount(u)} أقسام`}
              </td>
              <td className="px-4 py-3">
                <UserRowActions
                  user={u}
                  isCurrent={isCurrent}
                  canManage={canManage}
                  isReadOnly={isReadOnly}
                  onEdit={onEdit}
                  onDelete={onDelete}
                />
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  </div>
);
