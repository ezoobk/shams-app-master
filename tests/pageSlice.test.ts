import { describe, expect, it } from 'vitest';
import { pageSlice } from '../src/components/ui/pageWindow';

const items = Array.from({ length: 45 }, (_, i) => i + 1);

describe('pageSlice', () => {
  it('cuts a page and reports its range', () => {
    expect(pageSlice(items, 1, 20)).toMatchObject({ page: 1, totalPages: 3, from: 1, to: 20 });
    const last = pageSlice(items, 3, 20);
    expect(last.pageItems).toEqual([41, 42, 43, 44, 45]);
    expect([last.from, last.to]).toEqual([41, 45]);
  });

  it('clamps a page that no longer exists (after filtering)', () => {
    expect(pageSlice(items.slice(0, 5), 3, 20)).toMatchObject({ page: 1, totalPages: 1, from: 1, to: 5 });
    expect(pageSlice(items, 0, 20).page).toBe(1);
  });

  it('handles an empty list', () => {
    expect(pageSlice([], 2, 20)).toEqual({ pageItems: [], page: 1, totalPages: 1, from: 0, to: 0 });
  });
});
