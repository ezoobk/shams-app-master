import { useEffect, type MutableRefObject } from 'react';
import type { User } from '../types';

interface UseAuthActivityGuardParams {
  currentUser: User | null;
  sessionTimeoutHours: number;
  lastActivityRef: MutableRefObject<number>;
  lastSavedStorageRef: MutableRefObject<number>;
  onForceLogout: (notice: string) => void;
  onSyncClearUser: () => void;
}

export function useAuthActivityGuard({
  currentUser,
  sessionTimeoutHours,
  lastActivityRef,
  lastSavedStorageRef,
  onForceLogout,
  onSyncClearUser,
}: UseAuthActivityGuardParams): void {
  // Check if session has expired while app was closed, slept, or reloaded
  useEffect(() => {
    if (!currentUser) return;
    const lastActiveStr = localStorage.getItem('shams_last_activity');
    const timeoutHours = sessionTimeoutHours || 3;
    const timeoutMs = timeoutHours * 60 * 60 * 1000;

    if (lastActiveStr) {
      const lastActive = Number(lastActiveStr);
      if (!isNaN(lastActive) && Date.now() - lastActive > timeoutMs) {
        localStorage.removeItem('shams_last_activity');
        onForceLogout(
          `انتهت صلاحية الجلسة لعدم وجود نشاط لمدة تتجاوز ${timeoutHours} ساعات. يرجى تسجيل الدخول مجدداً.`
        );
      } else if (!isNaN(lastActive)) {
        lastActivityRef.current = lastActive;
      }
    } else {
      const now = Date.now();
      localStorage.setItem('shams_last_activity', now.toString());
      lastActivityRef.current = now;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Track user activity and auto-logout on inactivity
  useEffect(() => {
    if (!currentUser) return;

    const updateActivity = () => {
      const now = Date.now();
      lastActivityRef.current = now;
      if (now - lastSavedStorageRef.current > 30_000) {
        lastSavedStorageRef.current = now;
        localStorage.setItem('shams_last_activity', now.toString());
      }
    };

    const events = ['mousedown', 'mousemove', 'keydown', 'scroll', 'touchstart', 'click'];
    events.forEach((ev) => window.addEventListener(ev, updateActivity, { passive: true }));

    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === 'shams_last_activity' && e.newValue) {
        const val = Number(e.newValue);
        if (!isNaN(val) && val > lastActivityRef.current) {
          lastActivityRef.current = val;
        }
      }
      if (e.key === 'shams_current_user' && !e.newValue) {
        onSyncClearUser();
      }
    };
    window.addEventListener('storage', handleStorageChange);

    const checkInterval = setInterval(() => {
      const timeoutHours = sessionTimeoutHours || 3;
      const timeoutMs = timeoutHours * 60 * 60 * 1000;
      const storageVal = Number(localStorage.getItem('shams_last_activity')) || 0;
      const effectiveLast = Math.max(lastActivityRef.current, storageVal);
      if (Date.now() - effectiveLast > timeoutMs) {
        localStorage.removeItem('shams_last_activity');
        onForceLogout(`تم تسجيل الخروج تلقائياً لعدم وجود نشاط لمدة ${timeoutHours} ساعات.`);
        window.dispatchEvent(
          new CustomEvent('shams-audit-log', {
            detail: {
              actionType: 'logout',
              entityType: 'المستخدمون',
              entityId: currentUser.id,
              title: `تسجيل خروج تلقائي: ${currentUser.displayName}`,
              details: `تم إنهاء جلسة المستخدم تلقائياً بعد مرور ${timeoutHours} ساعات دون نشاط.`,
              userId: currentUser.id,
              userName: currentUser.username,
              userDisplayName: currentUser.displayName,
            },
          })
        );
      }
    }, 15_000);

    return () => {
      events.forEach((ev) => window.removeEventListener(ev, updateActivity));
      window.removeEventListener('storage', handleStorageChange);
      clearInterval(checkInterval);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentUser?.id, sessionTimeoutHours]);
}
