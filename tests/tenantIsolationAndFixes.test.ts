import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  clearTenantSlug,
  saveTenantSlug,
  TENANT_SLUG_STORAGE_KEY,
  type TenantProfile,
} from '../src/api/onboardingApi';
import {
  isMatchingTenantProfile,
  resolveAuthenticatedTenantSync,
  resolveHeaderBrandName,
} from '../src/context/authSessionHelpers';
import { LANGUAGE_SWITCHER_ENABLED } from '../src/context/I18nContext';
import { numberToArabicWords } from '../src/utils/formatters';

function createMemoryStorage(): Storage {
  const store = new Map<string, string>();
  return {
    get length() {
      return store.size;
    },
    clear: () => store.clear(),
    getItem: (key: string) => store.get(key) ?? null,
    key: (index: number) => Array.from(store.keys())[index] ?? null,
    removeItem: (key: string) => {
      store.delete(key);
    },
    setItem: (key: string, value: string) => {
      store.set(key, String(value));
    },
  };
}

describe('Pre-v1.0.0 bug fixes (Tenant isolation, I18n lock, Tafqeet)', () => {
  beforeEach(() => {
    const storage = createMemoryStorage();
    vi.stubGlobal('window', { localStorage: storage, location: { search: '' } });
    vi.stubGlobal('localStorage', storage);
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('overwrites stale shams_tenant_slug when restoring or starting a different tenant session', () => {
    // Simulate a prior registration in the same browser leaving "almarsaa" in localStorage
    saveTenantSlug('almarsaa');
    expect(window.localStorage.getItem(TENANT_SLUG_STORAGE_KEY)).toBe('almarsaa');

    const shamsTenant: TenantProfile = {
      id: '11111111-1111-1111-1111-111111111111',
      name: 'شمس للخدمات',
      slug: 'shams',
      plan: 'enterprise',
      status: 'active',
      trialEndsAt: null,
      maxUsers: 50,
      onboardingCompleted: true,
      onboardingCompletedAt: null,
      settings: {},
    };

    const almarsaaLeak: TenantProfile = {
      ...shamsTenant,
      id: '22222222-2222-2222-2222-222222222222',
      name: 'المرساة',
      slug: 'almarsaa',
    };

    const superAdminUser = {
      id: 'u-1',
      role: 'super_admin' as const,
      tenantId: shamsTenant.id,
      tenantSlug: 'shams',
    };

    // Stale/wrong tenant profile from another tenant must never overwrite super_admin's active tenant
    const rejectedSync = resolveAuthenticatedTenantSync({
      user: superAdminUser,
      profile: almarsaaLeak,
    });
    expect(rejectedSync.tenantProfile).toBeNull();
    expect(rejectedSync.tenantSlug).toBe('shams');
    expect(window.localStorage.getItem(TENANT_SLUG_STORAGE_KEY)).toBe('shams');

    // Matching tenant profile binds cleanly
    const matchedSync = resolveAuthenticatedTenantSync({
      user: superAdminUser,
      profile: shamsTenant,
    });
    expect(matchedSync.tenantProfile?.slug).toBe('shams');
    expect(window.localStorage.getItem(TENANT_SLUG_STORAGE_KEY)).toBe('shams');
  });

  it('clears stale shams_tenant_slug when authenticated session has no explicit tenantSlug', () => {
    saveTenantSlug('almarsaa');
    const sync = resolveAuthenticatedTenantSync({
      user: { id: 'u-admin', role: 'super_admin', tenantId: null, tenantSlug: null },
      profile: null,
    });
    expect(sync.tenantProfile).toBeNull();
    expect(sync.tenantSlug).toBe('shams');
    expect(window.localStorage.getItem(TENANT_SLUG_STORAGE_KEY)).toBeNull();

    clearTenantSlug();
    expect(window.localStorage.getItem(TENANT_SLUG_STORAGE_KEY)).toBeNull();
  });

  it('prevents mismatched tenant profile from leaking into header brand name for super_admin', () => {
    const almarsaaLeak: TenantProfile = {
      id: '22222222-2222-2222-2222-222222222222',
      name: 'المرساة',
      slug: 'almarsaa',
      plan: 'starter',
      status: 'trial',
      trialEndsAt: null,
      maxUsers: 5,
      onboardingCompleted: true,
      onboardingCompletedAt: null,
      settings: {},
    };
    const superAdmin = {
      role: 'super_admin' as const,
      tenantId: '11111111-1111-1111-1111-111111111111',
    };

    expect(isMatchingTenantProfile(superAdmin, almarsaaLeak)).toBe(false);
    expect(
      resolveHeaderBrandName({
        currentUser: superAdmin,
        tenantProfile: almarsaaLeak,
        companyNameAr: 'شركة شمس للأعمال المعدنية',
        fallbackTitle: 'منظومة شمس',
      })
    ).toBe('شركة شمس للأعمال المعدنية');
  });

  it('keeps language switcher disabled for v1.0.0 release while preserving single-currency tafqeet', () => {
    expect(LANGUAGE_SWITCHER_ENABLED).toBe(false);

    const words = numberToArabicWords(1250);
    expect(words).toContain('دينار ليبي');
    expect(words.match(/دينار ليبي/g)?.length).toBe(1);
    expect(words.endsWith('لا غير')).toBe(true);
  });
});
