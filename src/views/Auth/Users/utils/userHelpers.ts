import type { User } from '../../../../context/AuthContext';

/** Number of pages the user has any permission on (falls back to the legacy allowedPages list). */
export function userPageCount(u: User): number {
  const perms = u.permissions || {};
  return Object.keys(perms).filter((k) => perms[k].length > 0).length || (u.allowedPages || []).length;
}

/** The protected primary owner can never be deleted or demoted. */
export function isProtectedOwner(u: User): boolean {
  return Boolean(u.isOwner) || u.id === 'admin-root';
}
