import { describe, expect, it } from 'vitest';
import { buildThermalReceiptData, buildThermalReceiptHtml } from '../src/components/print/thermalPrintUtils';
import { INDUSTRY_KEYS } from '../src/config/industryProfiles';
import {
  draftLayout,
  moveButtonToPage,
  moveItem,
  putButton,
  removeButton,
  reorderButton,
  suggestedServicesPage,
  withoutLayout,
  withSavedLayout,
} from '../src/config/posBoards';
import { computePosTotals, normalizePosSettings, type PosLayout, type PosPage } from '../src/config/posSale';
import { resolvePermittedTab } from '../src/context/navigationHelpers';
import { applyPosDevice, normalizePosDevice } from '../src/views/Pos/posDevice';

const btn = (id: string) => ({ id, kind: 'custom' as const, label: id });
const pages: PosPage[] = [
  { id: 'p1', name: 'أ', buttons: [btn('a'), btn('b'), btn('c')] },
  { id: 'p2', name: 'ب', buttons: [btn('d')] },
];
const ids = (list: PosPage[]) => list.map((p) => p.buttons.map((b) => b.id).join(''));
const layout = (id: string, extra: Partial<PosLayout> = {}): PosLayout => ({
  id,
  name: id,
  pages: [],
  settings: {},
  isDefault: false,
  assignedUserIds: [],
  orderIndex: 1,
  ...extra,
});

describe('quick sale boards', () => {
  it('reorders buttons in a page and moves them between pages', () => {
    expect(moveItem([1, 2, 3], 0, 2)).toEqual([2, 3, 1]);
    expect(moveItem([1, 2, 3], 0, -1)).toEqual([1, 2, 3]);
    expect(moveItem([1, 2, 3], 2, 9)).toEqual([1, 2, 3]);
    expect(ids(reorderButton(pages, 'c', 'a'))).toEqual(['cab', 'd']);
    // A button of another page is not in the way.
    expect(ids(reorderButton(pages, 'a', 'd'))).toEqual(['abc', 'd']);
    expect(ids(moveButtonToPage(pages, 'b', 'p2'))).toEqual(['ac', 'db']);
    expect(ids(moveButtonToPage(pages, 'b', 'gone'))).toEqual(['abc', 'd']);
    expect(ids(pages)).toEqual(['abc', 'd']);
  });

  it('adds a button to its page, replaces it in place, and removes it', () => {
    const added = putButton(pages, 'p2', btn('e'));
    expect(ids(added)).toEqual(['abc', 'de']);
    const edited = putButton(added, 'p2', { ...btn('a'), label: 'جديد' });
    expect(ids(edited)).toEqual(['abc', 'de']);
    expect(edited[0].buttons[0].label).toBe('جديد');
    expect(ids(removeButton(edited, 'a'))).toEqual(['bc', 'de']);
  });

  it('copies a board with ids of its own', () => {
    const copy = draftLayout('نسخة', pages, { columns: 6 });
    expect(copy.pages.map((p) => p.name)).toEqual(['أ', 'ب']);
    expect(copy.pages[0].id).not.toBe('p1');
    expect(new Set(copy.pages.flatMap((p) => p.buttons.map((b) => b.id))).size).toBe(4);
    expect(copy.settings.columns).toBe(6);
  });

  it('keeps exactly one default layout and one layout per user', () => {
    const first = withSavedLayout([], layout('A', { assignedUserIds: ['u1'] }));
    expect(first[0].isDefault).toBe(true);
    const two = withSavedLayout(first, layout('B', { isDefault: true, assignedUserIds: ['u1', 'u2'] }));
    expect(two.map((l) => [l.id, l.isDefault, l.assignedUserIds])).toEqual([
      ['A', false, []],
      ['B', true, ['u1', 'u2']],
    ]);
    expect(two[1].orderIndex).toBeGreaterThan(two[0].orderIndex ?? 0);
    // Saving the only default without its flag keeps it the default.
    expect(withSavedLayout(two, { ...two[1], isDefault: false })[1].isDefault).toBe(true);
    expect(withoutLayout(two, 'B')).toMatchObject([{ id: 'A', isDefault: true }]);
    expect(withoutLayout(first, 'A')).toEqual([]);
  });

  it('suggests services for every activity', () => {
    for (const key of INDUSTRY_KEYS) {
      const page = suggestedServicesPage(key);
      expect(page.buttons.length).toBeGreaterThan(0);
      expect(page.buttons.every((b) => b.kind === 'fixed' && b.label)).toBe(true);
    }
  });

  it('applies this device over the layout, ignoring unknown values', () => {
    const settings = normalizePosSettings({ buttonSize: 'lg', receiptFormat: 'a4' });
    expect(applyPosDevice(settings, normalizePosDevice({ buttonSize: 'huge' }))).toEqual(settings);
    expect(applyPosDevice(settings, normalizePosDevice({ buttonSize: 'sm' }))).toMatchObject({
      buttonSize: 'sm',
      receiptFormat: 'a4',
    });
  });

  it('prints the receipt footer, escaped, and only when there is one', () => {
    const inv = { id: 'F-1', items: [], netTotal: 5 };
    expect(buildThermalReceiptData(inv, {}).footer).toBeUndefined();
    const html = buildThermalReceiptHtml(
      buildThermalReceiptData({ ...inv, receiptFooter: 'الاستبدال خلال <3> أيام' }, {})
    );
    expect(html).toContain('الاستبدال خلال &lt;3&gt; أيام');
  });

  it('opens on the quick sale for a cashier with nothing else', () => {
    expect(resolvePermittedTab('dashboard', (page) => page === 'pos', true)).toBe('pos');
  });

  it('totals with the unit price the invoice stores', () => {
    expect(computePosTotals([{ qty: 1000, unitPrice: 0.3334 }], 'fixed', 0).netTotal).toBe(333);
  });
});
