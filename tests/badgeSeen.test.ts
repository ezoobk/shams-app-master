import { describe, it, expect, vi } from 'vitest';
import { countUnseen, rememberSeen } from '../src/hooks/badgeSeen';
import { forgetSavedNavigation } from '../src/context/navigationHelpers';

const rows = (...ids: string[]) => ids.map((id) => ({ id }));

describe('sidebar counters', () => {
  it('counts nothing on a page with no record yet', () => {
    expect(countUnseen({}, 'invoices', rows('a', 'b'))).toBe(0);
  });

  it('takes what is loaded as seen only once lists settle', () => {
    const lists = { invoices: rows('a', 'b') };
    expect(rememberSeen({}, lists, 'dashboard', false)).toEqual({});
    expect(rememberSeen({}, lists, 'dashboard', true)).toEqual({ invoices: ['a', 'b'] });
  });

  it('stays at zero after leaving the page, whatever the record dates', () => {
    let seen = rememberSeen({}, { invoices: rows('a', 'b') }, 'invoices', false);
    seen = rememberSeen(seen, { invoices: rows('a', 'b') }, 'dashboard', true);
    expect(countUnseen(seen, 'invoices', rows('a', 'b'))).toBe(0);
  });

  it('counts records added while on another page', () => {
    const seen = { invoices: ['a'] };
    const next = rememberSeen(seen, { invoices: rows('a', 'b', 'c') }, 'dashboard', true);
    expect(next).toBe(seen);
    expect(countUnseen(next, 'invoices', rows('a', 'b', 'c'))).toBe(2);
  });
});

describe('sign-in start page', () => {
  it('drops the saved page', () => {
    const replaceState = vi.fn();
    forgetSavedNavigation({ replaceState });
    expect(replaceState).toHaveBeenCalledWith(null, '');
  });
});
