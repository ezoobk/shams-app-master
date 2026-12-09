import React from 'react';
import type { User } from '../../../../context/AuthContext';
import { userPageCount } from '../utils/userHelpers';
import { RoleBadge, SignStampBadges, UserIdentity, UserRowActions } from './UsersParts';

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
}) => (
  <div className="grid grid-cols-1 gap-3 bg-surface-muted/50 p-3 sm:p-4 md:grid-cols-2 xl:grid-cols-3">
    {users.map((u) => {
      const isCurrent = u.id === currentUser?.id;
      return (
        <article
          key={u.id}
          className={`flex flex-col justify-between gap-3 rounded-card border bg-surface-card p-4 shadow-card ${
            isCurrent ? 'border-brand-primary' : 'border-border-subtle'
          }`}
        >
          <div className="min-w-0 space-y-3">
            <div className="flex items-start justify-between gap-2 border-b border-border-subtle pb-2.5">
              <UserIdentity user={u} isCurrent={isCurrent} large />
              <div className="shrink-0">
                <RoleBadge role={u.role} />
              </div>
            </div>

            <dl className="grid grid-cols-2 gap-2 rounded-control bg-surface-muted p-2.5 text-xs">
              <div>
                <dt className="text-[10px] font-semibold text-ink-muted">اسم المستخدم</dt>
                <dd dir="ltr" className="break-all text-end font-mono font-semibold text-ink">
                  {u.username}
                </dd>
              </div>
              <div>
                <dt className="text-[10px] font-semibold text-ink-muted">الصلاحيات</dt>
                <dd className="font-semibold tabular-nums text-ink">
                  {u.role === 'admin' ? 'كافة الصلاحيات' : `${userPageCount(u)} أقسام`}
                </dd>
              </div>
            </dl>

            <SignStampBadges user={u} long />
          </div>

          <div className="flex items-center justify-end border-t border-border-subtle pt-2.5">
            <UserRowActions
              user={u}
              isCurrent={isCurrent}
              canManage={canManage}
              isReadOnly={isReadOnly}
              onEdit={onEdit}
              onDelete={onDelete}
            />
          </div>
        </article>
      );
    })}
  </div>
);
