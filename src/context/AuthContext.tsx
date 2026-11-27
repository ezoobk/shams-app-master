import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import { useLocalStorage } from '../hooks/useLocalStorage';
import { apiLogin, setAuthToken, getAuthToken, getAuthMe, getCollection, bulkUpsert, bulkDelete } from '../api/client';
import { verifyTwoFactorChallenge } from '../api/twoFactorApi';
import {
  getTenantProfile,
  resolveInitialTenantSlug,
  saveTenantSlug,
  type TenantProfile,
} from '../api/onboardingApi';

import type { User } from '../types';

export const PAGE_PERMISSIONS: Record<string, { label: string, actions: string[] }> = {
  dashboard:          { 
    label: 'لوحة التحكم', 
    actions: [
      'view',
      'view_stats',
      'view_invoices_summary',
      'view_purchases_summary',
      'view_wo_movements',
      'view_hr_card',
      'view_recent_activity',
      'qa_estimates',
      'qa_final_invoices',
      'qa_work_orders',
      'qa_shipping',
      'qa_letters',
      'view_hr_shortcuts'
    ] 
  },
  estimates:          { label: 'التقديرات والعروض', actions: ['view', 'create', 'edit', 'delete', 'print'] },
  workOrders:         { label: 'أوامر التصنيع', actions: ['view', 'create', 'edit', 'delete', 'print', 'change_status'] },
  invoices:           { label: 'سجل الصادر', actions: ['view', 'create', 'edit', 'delete', 'print'] },
  customers:          { label: 'العملاء', actions: ['view', 'create', 'edit', 'delete'] },
  suppliers:          { label: 'الموردون', actions: ['view', 'create', 'edit', 'delete'] },
  purchases:          { label: 'المشتريات', actions: ['view', 'create', 'edit', 'delete', 'print'] },
  drivers:            { label: 'السائقون', actions: ['view', 'create', 'edit', 'delete'] },
  materials:          { label: 'إدارة المواد', actions: ['view', 'create', 'edit', 'delete'] },
  worksOf:            { label: 'أنواع الأعمال', actions: ['view', 'create', 'edit', 'delete'] },
  estimateCategories: { label: 'تصنيف التقديرات', actions: ['view', 'create', 'edit', 'delete'] },
  hr:                 { label: 'الموارد البشرية', actions: ['view', 'create', 'edit', 'delete', 'sync', 'payroll', 'print'] },
  reports:            { label: 'التقارير والأداء', actions: ['view', 'view_financials', 'export'] },
  settings:           { label: 'الإعدادات العامة', actions: ['view', 'manage'] },
  users:              { label: 'إدارة المستخدمين', actions: ['view', 'manage'] },
  auditLog:           { label: 'سجل حركات النظام', actions: ['view', 'manage', 'export'] }
};

export const ACTION_LABELS: Record<string, string> = {
  view: 'عرض الصفحة',
  create: 'إضافة',
  edit: 'تعديل',
  delete: 'حذف',
  print: 'طباعة/تصدير',
  export: 'تصدير التقارير والبيانات',
  view_financials: 'عرض البيانات المالية',
  change_status: 'تغيير الحالة',
  sync: 'مزامنة جهاز البصمة',
  payroll: 'احتساب واعتماد مسير الرواتب',
  manage: 'إدارة وتعديل كامل',
  // Dashboard granular actions
  view_stats: 'إجماليات النظام العامة',
  view_invoices_summary: 'إجمالي الفواتير النهائية',
  view_purchases_summary: 'إجمالي فواتير المشتريات',
  view_wo_movements: 'آخر حركات أوامر التصنيع',
  view_hr_card: 'مؤشرات الموارد البشرية',
  view_recent_activity: 'أحدث السجلات والملفات',
  qa_estimates: 'اختصار فاتورة مبدئية',
  qa_final_invoices: 'اختصار فاتورة نهائية',
  qa_work_orders: 'اختصار أمر تصنيع',
  qa_shipping: 'اختصار أمر نقل',
  qa_letters: 'اختصار مراسلة',
  view_hr_shortcuts: 'اختصارات الموارد البشرية'
};

// Legacy fallback for ALL_PAGES exports mapping
export const ALL_PAGES = Object.keys(PAGE_PERMISSIONS).map(id => ({ id, label: PAGE_PERMISSIONS[id].label }));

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
  const [users, setUsers] = useState<User[]>([]);
  const [isInitializing, setIsInitializing] = useState<boolean>(true);
  const [tenantSlug, setTenantSlugState] = useState<string>(() => resolveInitialTenantSlug());
  const [tenantProfile, setTenantProfile] = useState<TenantProfile | null>(null);
  const [sessionTimeoutHours, setSessionTimeoutHoursState] = useLocalStorage<number>('shams_session_timeout_hours', 3);
  const [sessionExpiredNotice, setSessionExpiredNotice] = useState<string | null>(null);

  const isAuthenticated = !!currentUser && !!getAuthToken();

  const lastActivityRef = useRef<number>(Date.now());
  const lastSavedStorageRef = useRef<number>(Date.now());

  const setTenantSlug = useCallback((slug: string) => {
    const clean = slug.trim().toLowerCase() || 'shams';
    setTenantSlugState(clean);
    saveTenantSlug(clean);
  }, []);

  const refreshTenantProfile = useCallback(async () => {
    if (!getAuthToken()) {
      setTenantProfile(null);
      return;
    }
    const res = await getTenantProfile();
    if (res.success && res.data) {
      setTenantProfile(res.data);
      if (res.data.slug) {
        setTenantSlugState(res.data.slug);
        saveTenantSlug(res.data.slug);
      }
    }
  }, []);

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
              setCurrentUser(res.data.user);
              void refreshTenantProfile();
            } else {
              setAuthToken(null);
              setCurrentUser(null);
              setTenantProfile(null);
              setSessionExpiredNotice('انتهت صلاحية الجلسة أو يجب تسجيل الدخول مجدداً.');
            }
          }
        } catch (e) {
          // Network error: preserve local session
        }
      } else if (!token && currentUser) {
        setCurrentUser(null);
        setTenantProfile(null);
      }
      if (mounted) {
        setIsInitializing(false);
      }
    };
    initSession();
    return () => { mounted = false; };
  }, []);

  // Admin users collection loader (strictly RBAC protected and post-auth)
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

  const setSessionTimeoutHours = (hours: number) => {
    const valid = Math.max(0.5, Math.min(24, Number(hours) || 3));
    setSessionTimeoutHoursState(valid);
  };

  const clearSessionExpiredNotice = () => setSessionExpiredNotice(null);

  // Auto logout on HTTP 401 Unauthorized from backend
  React.useEffect(() => {
    const handleUnauthorized = () => {
      if (currentUser) {
        logout();
        setSessionExpiredNotice('انتهت صلاحية الجلسة أو يجب تسجيل الدخول مجدداً (401 Unauthorized).');
      }
    };
    window.addEventListener('shams-unauthorized', handleUnauthorized);
    return () => window.removeEventListener('shams-unauthorized', handleUnauthorized);
  }, [currentUser]);

  // Check if session has expired while app was closed, slept, or reloaded
  React.useEffect(() => {
    if (currentUser) {
      const lastActiveStr = localStorage.getItem('shams_last_activity');
      const timeoutHours = sessionTimeoutHours || 3;
      const timeoutMs = timeoutHours * 60 * 60 * 1000;

      if (lastActiveStr) {
        const lastActive = Number(lastActiveStr);
        if (!isNaN(lastActive) && Date.now() - lastActive > timeoutMs) {
          console.log(`[Auth] Session expired during offline period (> ${timeoutHours}h). Auto logging out.`);
          setCurrentUser(null);
          localStorage.removeItem('shams_last_activity');
          setSessionExpiredNotice(`انتهت صلاحية الجلسة لعدم وجود نشاط لمدة تتجاوز ${timeoutHours} ساعات. يرجى تسجيل الدخول مجدداً.`);
        } else if (!isNaN(lastActive)) {
          lastActivityRef.current = lastActive;
        }
      } else {
        localStorage.setItem('shams_last_activity', Date.now().toString());
        lastActivityRef.current = Date.now();
      }
    }
  }, []);

  // Track user activity and auto-logout on inactivity
  React.useEffect(() => {
    if (!currentUser) return;

    const updateActivity = () => {
      const now = Date.now();
      lastActivityRef.current = now;

      // Throttle localStorage writes to once every 30 seconds
      if (now - lastSavedStorageRef.current > 30_000) {
        lastSavedStorageRef.current = now;
        localStorage.setItem('shams_last_activity', now.toString());
      }
    };

    const events = ['mousedown', 'mousemove', 'keydown', 'scroll', 'touchstart', 'click'];
    events.forEach(ev => window.addEventListener(ev, updateActivity, { passive: true }));

    const handleStorageChange = (e: StorageEvent) => {
      if (e.key === 'shams_last_activity' && e.newValue) {
        const val = Number(e.newValue);
        if (!isNaN(val) && val > lastActivityRef.current) {
          lastActivityRef.current = val;
        }
      }
      if (e.key === 'shams_current_user' && !e.newValue) {
        setCurrentUser(null);
      }
    };
    window.addEventListener('storage', handleStorageChange);

    // Periodically check if inactivity timeout has elapsed
    const checkInterval = setInterval(() => {
      const timeoutHours = sessionTimeoutHours || 3;
      const timeoutMs = timeoutHours * 60 * 60 * 1000;
      const storageVal = Number(localStorage.getItem('shams_last_activity')) || 0;
      const effectiveLast = Math.max(lastActivityRef.current, storageVal);
      const idleTime = Date.now() - effectiveLast;

      if (idleTime > timeoutMs) {
        console.warn(`[Auth] Inactivity timeout reached (${idleTime}ms > ${timeoutMs}ms). Auto logging out.`);
        const loggedOutUser = currentUser;
        setCurrentUser(null);
        localStorage.removeItem('shams_last_activity');
        setSessionExpiredNotice(`تم تسجيل الخروج تلقائياً لعدم وجود نشاط لمدة ${timeoutHours} ساعات.`);

        window.dispatchEvent(new CustomEvent('shams-audit-log', {
          detail: {
            actionType: 'logout',
            entityType: 'المستخدمون',
            entityId: loggedOutUser.id,
            title: `تسجيل خروج تلقائي: ${loggedOutUser.displayName}`,
            details: `تم إنهاء جلسة المستخدم تلقائياً بعد مرور ${timeoutHours} ساعات دون نشاط.`,
            userId: loggedOutUser.id,
            userName: loggedOutUser.username,
            userDisplayName: loggedOutUser.displayName
          }
        }));
      }
    }, 15_000);

    return () => {
      events.forEach(ev => window.removeEventListener(ev, updateActivity));
      window.removeEventListener('storage', handleStorageChange);
      clearInterval(checkInterval);
    };
  }, [currentUser?.id, sessionTimeoutHours]);

  // Keep currentUser in sync with database users collection (to pick up fresh title, signature, stamp)
  React.useEffect(() => {
    if (currentUser && users && users.length > 0) {
      const fresh = users.find(u => u.id === currentUser.id || u.username === currentUser.username);
      if (fresh) {
        if (
          fresh.displayName !== currentUser.displayName ||
          fresh.jobTitle !== currentUser.jobTitle ||
          fresh.signature !== currentUser.signature ||
          fresh.stamp !== currentUser.stamp ||
          fresh.role !== currentUser.role
        ) {
          setCurrentUser(fresh);
        }
      }
    }
  }, [users, currentUser?.id]);

  const applyAuthenticatedSession = (rawUser: User, explicitSlug?: string) => {
    const finalUser: User = { ...rawUser };
    if (!finalUser.permissions) {
      finalUser.permissions = {};
      (finalUser.allowedPages || []).forEach(p => {
        finalUser.permissions[p] = PAGE_PERMISSIONS[p]?.actions || ['view'];
      });
    }
    if (finalUser.permissions.dashboard && finalUser.permissions.dashboard.includes('view')) {
      const hasGranular = finalUser.permissions.dashboard.some(a =>
        (a.startsWith('view_') && a !== 'view_financials') || a.startsWith('qa_')
      );
      if (!hasGranular) {
        finalUser.permissions.dashboard = [...PAGE_PERMISSIONS.dashboard.actions];
      }
    }
    const now = Date.now();
    lastActivityRef.current = now;
    lastSavedStorageRef.current = now;
    localStorage.setItem('shams_last_activity', now.toString());
    setSessionExpiredNotice(null);
    if (explicitSlug) setTenantSlug(explicitSlug);
    setCurrentUser(finalUser);
    void refreshTenantProfile();
    return finalUser;
  };

  const finalizeAuthenticatedUser = (
    user: User,
    cleanSlug?: string,
    responseTenantSlug?: string | null
  ): void => {
    const userWithSlug = user as User & { tenantSlug?: string };
    const resolvedSlug =
      cleanSlug || responseTenantSlug || userWithSlug.tenantSlug || undefined;
    const finalUser = applyAuthenticatedSession(user, resolvedSlug);
    window.dispatchEvent(new CustomEvent('shams-audit-log', {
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
    }));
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
        res.data?.challengeToken ?? (typeof res.challengeToken === 'string' ? res.challengeToken : undefined);
      const challengeToken = typeof rawChallenge === 'string' && rawChallenge ? rawChallenge : undefined;
      if (res.success && requiresTwoFactor && challengeToken) {
        return { success: true, requiresTwoFactor: true, challengeToken };
      }
      const user = res.data?.user || res.user;
      if (res.success && user) {
        const resSlug =
          typeof res.data === 'object' && res.data && 'tenantSlug' in res.data
            ? String((res.data as { tenantSlug?: string }).tenantSlug || '') || undefined
            : undefined;
        finalizeAuthenticatedUser(user, cleanSlug, resSlug);
        return { success: true };
      }
      return { success: false, error: res.error || 'اسم المستخدم أو كلمة المرور غير صحيحة' };
    } catch (err: unknown) {
      console.error('[AuthContext] Login API call error:', err);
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
      console.error('[AuthContext] 2FA verify call error:', err);
      const message = err instanceof Error ? err.message : undefined;
      return { success: false, error: message || 'تعذر التحقق من رمز المصادقة الثنائية' };
    }
  };

  const completeOnboardingSession = (user: User, slug?: string) => {
    applyAuthenticatedSession(user, slug);
  };

  const logout = () => {
    setAuthToken(null);
    localStorage.removeItem('shams_last_activity');
    setSessionExpiredNotice(null);
    setCurrentUser(null);
    setTenantProfile(null);
    setUsers([]);
  };

  const addUser = async (u: Omit<User, 'id'>): Promise<boolean> => {
    const newId = `user-${Date.now()}`;
    const newUser: User = { ...u, id: newId };
    const res = await bulkUpsert('users', [newUser]);
    if (res.success) {
      setUsers(prev => [...prev, newUser]);
      window.dispatchEvent(new CustomEvent('shams-audit-log', {
        detail: {
          actionType: 'create',
          entityType: 'إدارة المستخدمين',
          entityId: newId,
          title: `إضافة مستخدم جديد: ${u.displayName}`,
          details: `اسم الدخول: @${u.username} | الدور: ${u.role === 'admin' ? 'مدير' : 'مستخدم'}`
        }
      }));
      return true;
    }
    return false;
  };

  const updateUser = async (updated: User): Promise<boolean> => {
    const res = await bulkUpsert('users', [updated]);
    if (res.success) {
      setUsers(prev => prev.map(u => u.id === updated.id ? updated : u));
      // if editing current user, update session too
      if (currentUser?.id === updated.id) setCurrentUser(updated);
      window.dispatchEvent(new CustomEvent('shams-audit-log', {
        detail: {
          actionType: 'edit',
          entityType: 'إدارة المستخدمين',
          entityId: updated.id,
          title: `تعديل بيانات المستخدم: ${updated.displayName}`,
          details: `اسم الدخول: @${updated.username} | الدور: ${updated.role === 'admin' ? 'مدير' : 'مستخدم'}`
        }
      }));
      return true;
    }
    return false;
  };

  const deleteUser = async (id: string): Promise<boolean> => {
    const target = users.find(u => u.id === id);
    const res = await bulkDelete('users', [id]);
    if (res.success) {
      setUsers(prev => prev.filter(u => u.id !== id));
      window.dispatchEvent(new CustomEvent('shams-audit-log', {
        detail: {
          actionType: 'delete',
          entityType: 'إدارة المستخدمين',
          entityId: id,
          title: `حذف المستخدم: ${target?.displayName || id}`,
          details: target ? `اسم الدخول: @${target.username}` : `المعرف: ${id}`
        }
      }));
      return true;
    }
    return false;
  };

  const hasPermission = (pageId: string, action: string = 'view'): boolean => {
    if (!currentUser) return false;
    if (pageId === 'superAdmin') return currentUser.role === 'super_admin';
    if (currentUser.role === 'admin' || currentUser.role === 'super_admin') return true;
    
    // Migration fallback for legacy users active session
    let perms = currentUser.permissions;
    if (!perms) {
      perms = {};
      (currentUser.allowedPages || []).forEach(p => { perms[p] = PAGE_PERMISSIONS[p]?.actions || ['view']; });
    }
    
    const userActions = perms[pageId] || [];

    // Special backward compatibility for dashboard:
    // If a legacy user already had 'view' on dashboard prior to granular sub-permissions,
    // default to allowing all dashboard widgets until an administrator explicitly customizes their dashboard.
    if (pageId === 'dashboard' && action !== 'view' && userActions.includes('view')) {
      const hasConfiguredGranular = userActions.some(a => 
        (a.startsWith('view_') && a !== 'view_financials') || a.startsWith('qa_')
      );
      if (!hasConfiguredGranular) {
        return true;
      }
    }

    return userActions.includes(action);
  };

  return (
    <AuthContext.Provider value={{ 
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
      completeOnboardingSession,
      logout, 
      addUser, 
      updateUser, 
      deleteUser, 
      hasPermission,
      sessionTimeoutHours,
      setSessionTimeoutHours,
      sessionExpiredNotice,
      clearSessionExpiredNotice
    }}>
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => useContext(AuthContext);
