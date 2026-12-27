import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import { useLocalStorage } from '../hooks/useLocalStorage';
import { apiLogin, setAuthToken, getAuthToken, getAuthMe } from '../api/client';
import { verifyTwoFactorChallenge } from '../api/twoFactorApi';
import {
  clearTenantSlug,
  getTenantProfile,
  resolveInitialTenantSlug,
  resolveUrlTenantSlug,
  saveTenantSlug,
  type TenantProfile,
} from '../api/onboardingApi';
import {
  evaluateUserPermission,
  normalizeUserPermissions,
} from './authPermissions';
import { resolveAuthenticatedTenantSync } from './authSessionHelpers';
import { forgetSavedNavigation } from './navigationHelpers';
import { useAuthActivityGuard } from './useAuthActivityGuard';
import { useAuthUsersState } from './useAuthUsersState';
import type { User } from '../types';

// oxlint-disable-next-line react/only-export-components
export { ACTION_LABELS, ALL_PAGES, PAGE_PERMISSIONS } from './authPermissions';
export type { User };

type AuthContextType = {
  currentUser: User | null;
  users: User[];
  isAuthenticated: boolean;
  isInitializing: boolean;
  tenantSlug: string;
  setTenantSlug: (slug: string) => void;
  tenantProfile: TenantProfile | null;
  refreshTenantProfile: () => Promise<void>;
  login: (
    username: string,
    password: string,
    explicitSlug?: string
  ) => Promise<{ success: boolean; requiresTwoFactor?: boolean; challengeToken?: string; error?: string }>;
  verifyTwoFactorLogin: (
    challengeToken: string,
    code: string,
    explicitSlug?: string
  ) => Promise<{ success: boolean; error?: string }>;
  completeOnboardingSession: (user: User, slug?: string) => void;
  logout: () => void;
  addUser: (u: Omit<User, 'id'>) => Promise<boolean>;
  updateUser: (u: User) => Promise<boolean>;
  deleteUser: (id: string) => Promise<boolean>;
  hasPermission: (pageId: string, action?: string) => boolean;
  sessionTimeoutHours: number;
  setSessionTimeoutHours: (hours: number) => void;
  sessionExpiredNotice: string | null;
  clearSessionExpiredNotice: () => void;
};

const AuthContext = createContext<AuthContextType>(null!);

export const AuthProvider = ({ children }: { children: React.ReactNode }) => {
  const [currentUser, setCurrentUser] = useLocalStorage<User | null>('shams_current_user', null);
  const [isInitializing, setIsInitializing] = useState<boolean>(true);
  const [tenantSlug, setTenantSlugState] = useState<string>(() => resolveInitialTenantSlug());
  const [tenantProfile, setTenantProfile] = useState<TenantProfile | null>(null);
  const [sessionTimeoutHours, setSessionTimeoutHoursState] = useLocalStorage<number>(
    'shams_session_timeout_hours',
    3
  );
  const [sessionExpiredNotice, setSessionExpiredNotice] = useState<string | null>(null);

  const isAuthenticated = !!currentUser && !!getAuthToken();
  const lastActivityRef = useRef<number>(Date.now());
  const lastSavedStorageRef = useRef<number>(Date.now());

  const { users, setUsers, addUser, updateUser, deleteUser } = useAuthUsersState({
    isAuthenticated,
    currentUser,
    setCurrentUser,
  });

  const setTenantSlug = useCallback((slug: string) => {
    const clean = slug.trim().toLowerCase() || 'shams';
    setTenantSlugState(clean);
    saveTenantSlug(clean);
  }, []);

  const syncTenantProfile = useCallback(
    async (targetUser: User | null, explicitSlug?: string | null) => {
      if (!getAuthToken() || !targetUser) {
        setTenantProfile(null);
        return;
      }
      const res = await getTenantProfile();
      const sync = resolveAuthenticatedTenantSync({
        user: targetUser,
        profile: res.success ? res.data : null,
        explicitSlug,
      });
      setTenantProfile(sync.tenantProfile);
      setTenantSlugState(sync.tenantSlug);
    },
    []
  );

  const refreshTenantProfile = useCallback(async () => {
    await syncTenantProfile(currentUser);
  }, [currentUser, syncTenantProfile]);

  const logout = useCallback(() => {
    setAuthToken(null);
    clearTenantSlug();
    setTenantSlugState(resolveUrlTenantSlug() || 'shams');
    localStorage.removeItem('shams_last_activity');
    forgetSavedNavigation();
    setSessionExpiredNotice(null);
    setCurrentUser(null);
    setTenantProfile(null);
    setUsers([]);
  }, [setCurrentUser, setUsers]);

  // Initialize and validate session on mount
  useEffect(() => {
    let mounted = true;
    const initSession = async () => {
      const token = getAuthToken();
      if (token && currentUser) {
        try {
          const res = await getAuthMe();
          if (mounted) {
            if (res.success && res.data?.user) {
              const sync = resolveAuthenticatedTenantSync({
                user: res.data.user,
                explicitSlug: res.data.tenantSlug,
              });
              setTenantSlugState(sync.tenantSlug);
              setCurrentUser(res.data.user);
              void syncTenantProfile(res.data.user, res.data.tenantSlug);
            } else if (res.status === 429) {
              // Too many requests says nothing about the session: keep it, the next request checks it anyway.
              void syncTenantProfile(currentUser);
            } else {
              setAuthToken(null);
              clearTenantSlug();
              setTenantSlugState(resolveUrlTenantSlug() || 'shams');
              setCurrentUser(null);
              setTenantProfile(null);
              setSessionExpiredNotice('انتهت صلاحية الجلسة أو يجب تسجيل الدخول مجدداً.');
            }
          }
        } catch {
          // Network error: preserve local session
        }
      } else if (!token && currentUser) {
        clearTenantSlug();
        setTenantSlugState(resolveUrlTenantSlug() || 'shams');
        setCurrentUser(null);
        setTenantProfile(null);
      }
      if (mounted) setIsInitializing(false);
    };
    initSession();
    return () => {
      mounted = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Auto logout on HTTP 401 Unauthorized from backend
  useEffect(() => {
    const handleUnauthorized = () => {
      if (currentUser) {
        logout();
        setSessionExpiredNotice('انتهت صلاحية الجلسة أو يجب تسجيل الدخول مجدداً (401 Unauthorized).');
      }
    };
    window.addEventListener('shams-unauthorized', handleUnauthorized);
    return () => window.removeEventListener('shams-unauthorized', handleUnauthorized);
  }, [currentUser, logout]);

  useAuthActivityGuard({
    currentUser,
    sessionTimeoutHours,
    lastActivityRef,
    lastSavedStorageRef,
    onForceLogout: (notice) => {
      setCurrentUser(null);
      setSessionExpiredNotice(notice);
    },
    onSyncClearUser: () => setCurrentUser(null),
  });

  const applyAuthenticatedSession = (rawUser: User, explicitSlug?: string) => {
    const finalUser = normalizeUserPermissions(rawUser);
    const now = Date.now();
    lastActivityRef.current = now;
    lastSavedStorageRef.current = now;
    localStorage.setItem('shams_last_activity', now.toString());
    setSessionExpiredNotice(null);
    const sync = resolveAuthenticatedTenantSync({ user: finalUser, explicitSlug });
    setTenantProfile(null);
    setTenantSlugState(sync.tenantSlug);
    setCurrentUser(finalUser);
    void syncTenantProfile(finalUser, explicitSlug);
    return finalUser;
  };

  const finalizeAuthenticatedUser = (
    user: User,
    cleanSlug?: string,
    responseTenantSlug?: string | null
  ): void => {
    const resolvedSlug =
      responseTenantSlug || user.tenantSlug || cleanSlug || undefined;
    forgetSavedNavigation();
    const finalUser = applyAuthenticatedSession(user, resolvedSlug);
    window.dispatchEvent(
      new CustomEvent('shams-audit-log', {
        detail: {
          actionType: 'login',
          entityType: 'المستخدمون',
          entityId: finalUser.id,
          title: `تسجيل دخول: ${finalUser.displayName}`,
          details: `اسم الحساب: @${finalUser.username} | الدور: ${finalUser.role === 'admin' ? 'مدير' : 'مستخدم'}`,
          userId: finalUser.id,
          userName: finalUser.username,
          userDisplayName: finalUser.displayName,
        },
      })
    );
  };

  const login = async (
    username: string,
    password: string,
    explicitSlug?: string
  ): Promise<{ success: boolean; requiresTwoFactor?: boolean; challengeToken?: string; error?: string }> => {
    try {
      const cleanSlug = explicitSlug?.trim().toLowerCase() || undefined;
      const res = await apiLogin(username.trim(), password, cleanSlug);
      const requiresTwoFactor = Boolean(res.requiresTwoFactor || res.data?.requiresTwoFactor);
      const rawChallenge =
        res.data?.challengeToken ??
        (typeof res.challengeToken === 'string' ? res.challengeToken : undefined);
      const challengeToken = typeof rawChallenge === 'string' && rawChallenge ? rawChallenge : undefined;
      if (res.success && requiresTwoFactor && challengeToken) {
        return { success: true, requiresTwoFactor: true, challengeToken };
      }
      const user = res.data?.user || res.user;
      if (res.success && user) {
        const resSlug =
          typeof res.data === 'object' && res.data && 'tenantSlug' in res.data
            ? String(res.data.tenantSlug || '') || undefined
            : undefined;
        finalizeAuthenticatedUser(user, cleanSlug, resSlug);
        return { success: true };
      }
      return { success: false, error: res.error || 'اسم المستخدم أو كلمة المرور غير صحيحة' };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : undefined;
      return { success: false, error: message || 'حدث خطأ في الاتصال بالخادم أثناء تسجيل الدخول' };
    }
  };

  const verifyTwoFactorLogin = async (
    challengeToken: string,
    code: string,
    explicitSlug?: string
  ): Promise<{ success: boolean; error?: string }> => {
    try {
      const cleanSlug = explicitSlug?.trim().toLowerCase() || undefined;
      const res = await verifyTwoFactorChallenge(challengeToken, code.trim());
      const user = res.data?.user || res.user;
      if (res.success && user) {
        finalizeAuthenticatedUser(user, cleanSlug, res.data?.tenantSlug);
        return { success: true };
      }
      return { success: false, error: res.error || 'رمز التحقق بخطوتين غير صحيح أو منتهي الصلاحية' };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : undefined;
      return { success: false, error: message || 'تعذر التحقق من رمز المصادقة الثنائية' };
    }
  };

  return (
    <AuthContext.Provider
      value={{
        currentUser,
        users,
        isAuthenticated,
        isInitializing,
        tenantSlug,
        setTenantSlug,
        tenantProfile,
        refreshTenantProfile,
        login,
        verifyTwoFactorLogin,
        completeOnboardingSession: (user, slug) => {
          applyAuthenticatedSession(user, slug);
        },
        logout,
        addUser,
        updateUser,
        deleteUser,
        hasPermission: (pageId, action) => evaluateUserPermission(currentUser, pageId, action),
        sessionTimeoutHours,
        setSessionTimeoutHours: (hours) => {
          setSessionTimeoutHoursState(Math.max(0.5, Math.min(24, Number(hours) || 3)));
        },
        sessionExpiredNotice,
        clearSessionExpiredNotice: () => setSessionExpiredNotice(null),
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

// oxlint-disable-next-line react/only-export-components
export const useAuth = () => useContext(AuthContext);
