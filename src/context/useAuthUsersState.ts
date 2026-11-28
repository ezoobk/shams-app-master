import { useCallback, useEffect, useState } from 'react';
import { bulkDelete, bulkUpsert, getCollection } from '../api/client';
import type { User } from '../types';

interface UseAuthUsersStateParams {
  isAuthenticated: boolean;
  currentUser: User | null;
  setCurrentUser: (user: User | null) => void;
}

export function useAuthUsersState({
  isAuthenticated,
  currentUser,
  setCurrentUser,
}: UseAuthUsersStateParams) {
  const [users, setUsers] = useState<User[]>([]);

  const loadAdminUsers = useCallback(async () => {
    if (!isAuthenticated || currentUser?.role !== 'admin') {
      setUsers([]);
      return;
    }
    try {
      const res = await getCollection<User>('users');
      if (res.success && res.data) {
        setUsers(res.data);
      }
    } catch (e) {
      console.error('[AuthContext] Failed to load users collection:', e);
    }
  }, [isAuthenticated, currentUser?.role]);

  useEffect(() => {
    loadAdminUsers();
    const handleDbChange = (e: Event) => {
      if ((e as CustomEvent)?.detail === 'users') {
        loadAdminUsers();
      }
    };
    window.addEventListener('shams-db-change', handleDbChange);
    return () => window.removeEventListener('shams-db-change', handleDbChange);
  }, [loadAdminUsers]);

  // Keep currentUser synced if updated in users collection (e.g. avatar/displayName/permissions)
  useEffect(() => {
    if (currentUser && users.length > 0) {
      const fresh = users.find((u) => u.id === currentUser.id);
      if (fresh) {
        const freshPerms = JSON.stringify(fresh.permissions);
        const curPerms = JSON.stringify(currentUser.permissions);
        if (
          freshPerms !== curPerms ||
          fresh.role !== currentUser.role ||
          fresh.displayName !== currentUser.displayName ||
          fresh.stamp !== currentUser.stamp ||
          fresh.signature !== currentUser.signature
        ) {
          setCurrentUser(fresh);
        }
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [users, currentUser?.id]);

  const addUser = async (u: Omit<User, 'id'>): Promise<boolean> => {
    const newId = `user-${Date.now()}`;
    const newUser: User = { ...u, id: newId };
    const res = await bulkUpsert('users', [newUser]);
    if (!res.success) return false;
    setUsers((prev) => [...prev, newUser]);
    window.dispatchEvent(
      new CustomEvent('shams-audit-log', {
        detail: {
          actionType: 'create',
          entityType: 'إدارة المستخدمين',
          entityId: newId,
          title: `إضافة مستخدم جديد: ${u.displayName}`,
          details: `اسم الدخول: @${u.username} | الدور: ${u.role === 'admin' ? 'مدير' : 'مستخدم'}`,
        },
      })
    );
    return true;
  };

  const updateUser = async (updated: User): Promise<boolean> => {
    const res = await bulkUpsert('users', [updated]);
    if (!res.success) return false;
    setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
    if (currentUser?.id === updated.id) setCurrentUser(updated);
    window.dispatchEvent(
      new CustomEvent('shams-audit-log', {
        detail: {
          actionType: 'edit',
          entityType: 'إدارة المستخدمين',
          entityId: updated.id,
          title: `تعديل بيانات المستخدم: ${updated.displayName}`,
          details: `اسم الدخول: @${updated.username} | الدور: ${updated.role === 'admin' ? 'مدير' : 'مستخدم'}`,
        },
      })
    );
    return true;
  };

  const deleteUser = async (id: string): Promise<boolean> => {
    const target = users.find((u) => u.id === id);
    const res = await bulkDelete('users', [id]);
    if (!res.success) return false;
    setUsers((prev) => prev.filter((u) => u.id !== id));
    window.dispatchEvent(
      new CustomEvent('shams-audit-log', {
        detail: {
          actionType: 'delete',
          entityType: 'إدارة المستخدمين',
          entityId: id,
          title: `حذف المستخدم: ${target?.displayName || id}`,
          details: target ? `اسم الدخول: @${target.username}` : `المعرف: ${id}`,
        },
      })
    );
    return true;
  };

  return { users, setUsers, addUser, updateUser, deleteUser };
}
