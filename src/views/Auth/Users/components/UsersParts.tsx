import React from 'react';
import { Crown, Edit, FileSignature, Lock, Shield, Stamp, Trash2 } from 'lucide-react';
import type { User } from '../../../../context/AuthContext';
import { Badge } from '../../../../components/ui/Badge';
import { IconButton } from '../../../../components/ui/Button';
import { isProtectedOwner } from '../utils/userHelpers';

export const UserIdentity: React.FC<{ user: User; isCurrent: boolean; large?: boolean }> = ({
  user,
  isCurrent,
  large,
}) => (
  <div className="min-w-0">
    <div className={`flex flex-wrap items-center gap-1.5 font-bold text-ink ${large ? 'text-base' : 'text-sm'}`}>
      <span className="break-words">{user.displayName}</span>
      {user.isOwner && (
        <Badge tone="warning" className="whitespace-nowrap">
          <Crown className="h-3 w-3" aria-hidden /> المالك الأساسي
        </Badge>
      )}
      {isCurrent && <Badge tone="brand">أنت</Badge>}
    </div>
    {user.jobTitle && <div className="mt-0.5 break-words text-xs text-ink-muted">{user.jobTitle}</div>}
  </div>
);

export const RoleBadge: React.FC<{ role: User['role'] }> = ({ role }) =>
  role === 'admin' ? (
    <Badge tone="brand" className="whitespace-nowrap">
      <Shield className="h-3 w-3" aria-hidden /> مدير
    </Badge>
  ) : (
    <Badge tone="neutral">مستخدم</Badge>
  );

export const SignStampBadges: React.FC<{ user: User; long?: boolean }> = ({ user, long }) => (
  <div className="flex flex-wrap items-center gap-1.5">
    {user.signature ? (
      <Badge tone="info" title="التوقيع الرقمي مسجل" className="whitespace-nowrap">
        <FileSignature className="h-3 w-3" aria-hidden /> {long ? 'توقيع مسجل' : 'توقيع'}
      </Badge>
    ) : (
      <span className="text-[11px] text-ink-muted">بلا توقيع</span>
    )}
    {user.stamp ? (
      <Badge tone="info" title="الختم الرقمي مسجل" className="whitespace-nowrap">
        <Stamp className="h-3 w-3" aria-hidden /> {long ? 'ختم مسجل' : 'ختم'}
      </Badge>
    ) : (
      <span className="text-[11px] text-ink-muted">بلا ختم</span>
    )}
  </div>
);

interface UserRowActionsProps {
  user: User;
  isCurrent: boolean;
  canManage: boolean;
  isReadOnly: boolean;
  onEdit: (u: User) => void;
  onDelete: (u: User) => void;
}

/** Edit / protected-lock / delete controls, identical for table rows and cards. */
export const UserRowActions: React.FC<UserRowActionsProps> = ({
  user,
  isCurrent,
  canManage,
  isReadOnly,
  onEdit,
  onDelete,
}) => {
  if (!canManage && !isCurrent) return <span className="text-xs text-ink-muted">عرض فقط</span>;
  return (
    <div className="flex flex-nowrap items-center justify-center gap-1">
      <IconButton icon={Edit} label={`تعديل ${user.displayName}`} size="sm" onClick={() => onEdit(user)} />
      {canManage &&
        (isProtectedOwner(user) ? (
          <span
            className="flex h-8 w-8 cursor-not-allowed items-center justify-center text-warning-ink"
            title="المالك الأساسي محمي من الحذف"
            aria-label="المالك الأساسي محمي من الحذف"
            role="img"
          >
            <Lock className="h-4 w-4" aria-hidden />
          </span>
        ) : (
          !isCurrent && (
            <IconButton
              icon={Trash2}
              label={`حذف ${user.displayName}`}
              size="sm"
              disabled={isReadOnly}
              onClick={() => onDelete(user)}
              className="text-danger-ink hover:bg-danger-soft hover:text-danger-ink"
            />
          )
        ))}
    </div>
  );
};
