import { describe, expect, it } from 'vitest';
import { resolvePublicEntryScreen } from '../src/views/Landing/landingVisibility';
import { arCount } from '../src/utils/arabicCount';
import { landingNavLinks } from '../src/views/Landing/landingNav';

const base = { search: '', protocol: 'https:', userAgent: 'Mozilla/5.0', isReturningUser: false };

describe('resolvePublicEntryScreen', () => {
  it('shows the landing page to first-time visitors', () => {
    expect(resolvePublicEntryScreen(base)).toBe('landing');
  });
  it('sends returning users to the login form', () => {
    expect(resolvePublicEntryScreen({ ...base, isReturningUser: true })).toBe('login');
  });
  it('honours explicit ?mode= links', () => {
    expect(resolvePublicEntryScreen({ ...base, search: '?mode=register' })).toBe('register');
    expect(resolvePublicEntryScreen({ ...base, search: '?mode=login' })).toBe('login');
    expect(resolvePublicEntryScreen({ ...base, search: '?mode=landing', isReturningUser: true })).toBe('landing');
  });
  it('skips the landing page for company links and the desktop app', () => {
    expect(resolvePublicEntryScreen({ ...base, search: '?tenant=acme' })).toBe('login');
    expect(resolvePublicEntryScreen({ ...base, protocol: 'file:' })).toBe('login');
    expect(resolvePublicEntryScreen({ ...base, userAgent: 'Mozilla/5.0 Electron/30.0' })).toBe('login');
  });
});

describe('arCount', () => {
  const noun = { one: 'جهاز واحد', two: 'جهازان', few: 'أجهزة', many: 'جهازاً', hundred: 'جهاز' };
  it('agrees with the number', () => {
    expect(arCount(1, noun)).toBe('جهاز واحد');
    expect(arCount(2, noun)).toBe('جهازان');
    expect(arCount(3, noun)).toBe('3 أجهزة');
    expect(arCount(10, noun)).toBe('10 أجهزة');
    expect(arCount(15, noun)).toBe('15 جهازاً');
    expect(arCount(100, noun)).toBe('100 جهاز');
    expect(arCount(103, noun)).toBe('103 أجهزة');
  });
});

describe('landingNavLinks', () => {
  it('keeps section links on the landing page itself', () => {
    const links = landingNavLinks('landing');
    expect(links.find((l) => l.key === 'pricing')?.href).toBe('#pricing');
    expect(links.some((l) => l.active)).toBe(false);
  });
  it('sends public pages back to the landing sections, even for returning users', () => {
    const links = landingNavLinks('requests');
    expect(links.find((l) => l.key === 'pricing')?.href).toBe('?mode=landing#pricing');
    expect(links.find((l) => l.key === 'customers')?.href).toBe('?page=customers');
    expect(links.filter((l) => l.active).map((l) => l.key)).toEqual(['requests']);
  });
});
