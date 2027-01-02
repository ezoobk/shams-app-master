import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { EMPTY_GUIDE_STATE, mergeGuideState, normalizeGuideState } from '../src/config/guideState';
import { PAGE_GUIDES, TOUR_STEPS, WELCOME_KEY, placeCard, resolveGuideKey, visibleSteps, type GuideContext } from '../src/config/pageGuides';

const source = readdirSync('src', { recursive: true, encoding: 'utf8' })
  .filter((f) => f.endsWith('.tsx'))
  .map((f) => readFileSync(join('src', f), 'utf8'))
  .join('\n');

const ctx = (over: Partial<GuideContext> = {}): GuideContext => ({ can: () => true, noSections: false, ...over });
const all = () => true;

describe('guide state', () => {
  it('starts empty, with pages not explaining themselves', () => {
    expect(normalizeGuideState({})).toEqual(EMPTY_GUIDE_STATE);
    expect(normalizeGuideState(null)).toEqual(EMPTY_GUIDE_STATE);
    expect(EMPTY_GUIDE_STATE.autoPages).toBe(false);
  });

  it('ignores the older setting that was on for everyone', () => {
    expect(normalizeGuideState({ seen: ['welcome'], auto: true })).toEqual({ seen: ['welcome'], autoPages: false });
  });

  it('drops invalid and repeated keys', () => {
    expect(normalizeGuideState({ seen: ['pos', 'pos', 'bad id', 4], autoPages: true })).toEqual({ seen: ['pos'], autoPages: true });
  });

  it('keeps what either device has seen and takes the newer choice', () => {
    expect(mergeGuideState({ seen: ['welcome', 'pos'], autoPages: true }, { seen: ['settings'], autoPages: false })).toEqual({
      seen: ['welcome', 'pos', 'settings'],
      autoPages: false,
    });
  });

  it('accepts every guide key', () => {
    const keys = [WELCOME_KEY, ...Object.keys(PAGE_GUIDES)];
    expect(normalizeGuideState({ seen: keys }).seen).toEqual(keys);
  });
});

describe('guide content', () => {
  const guides = [['tour', TOUR_STEPS] as const, ...Object.entries(PAGE_GUIDES).map(([k, g]) => [k, g.steps] as const)];

  it.each(guides)('%s has 3 to 5 steps in an established company', (_key, steps) => {
    const count = visibleSteps(steps, ctx(), all).length;
    expect(count).toBeGreaterThanOrEqual(3);
    expect(count).toBeLessThanOrEqual(5);
  });

  it.each(guides)('%s points only at elements that exist', (_key, steps) => {
    for (const name of steps.flatMap((s) => (s.target ? [s.target].flat() : []))) {
      // Written as an attribute, or as a string inside a conditional one.
      expect(new RegExp(`data-guide=(?:"${name}"|\\{[^}\\n]*'${name}')`).test(source), name).toBe(true);
    }
  });
});

describe('visibleSteps', () => {
  it('skips a step whose element is not on screen', () => {
    const steps = visibleSteps(PAGE_GUIDES.estimates.steps, ctx(), (name) => name !== 'est-new');
    expect(steps.some((s) => s.target === 'est-new')).toBe(false);
    expect(steps.length).toBeGreaterThan(0);
  });

  it('sends a manager without sections to the settings, and others to their manager', () => {
    const manager = visibleSteps(PAGE_GUIDES.calculator.steps, ctx({ noSections: true }), all);
    expect(manager[0].action?.tab).toBe('settings');
    const other = visibleSteps(PAGE_GUIDES.calculator.steps, ctx({ noSections: true, can: (p) => p !== 'settings' }), all);
    expect(other[0].action).toBeUndefined();
    expect(other[0].title).toBe(manager[0].title);
    expect(other.length).toBe(manager.length);
  });
});

describe('resolveGuideKey', () => {
  it('follows what is on screen', () => {
    expect(resolveGuideKey('estimates', 'list', 'estimates')).toBe('estimates');
    expect(resolveGuideKey('estimates', 'calculator', 'estimates')).toBe('calculator');
    expect(resolveGuideKey('estimates', 'list', 'sections')).toBeNull();
    expect(resolveGuideKey('invoices', 'edit_invoice', 'estimates')).toBeNull();
    expect(resolveGuideKey('hr', 'list', 'estimates')).toBeNull();
  });
});

describe('placeCard', () => {
  const card = { width: 340, height: 200 };
  it.each([
    ['desktop', { width: 1280, height: 720 }],
    ['phone', { width: 375, height: 667 }],
  ])('keeps the card inside a %s window', (_name, view) => {
    const targets = [
      null,
      { top: 4, left: 4, width: 60, height: 40 },
      { top: view.height - 50, left: view.width - 60, width: 56, height: 46 },
      { top: 4, left: 4, width: view.width - 8, height: view.height - 8 },
    ];
    for (const t of targets) {
      const p = placeCard(t, card, view);
      expect(p.top).toBeGreaterThanOrEqual(0);
      expect(p.left).toBeGreaterThanOrEqual(0);
      expect(p.top + card.height).toBeLessThanOrEqual(view.height);
      expect(p.left + card.width).toBeLessThanOrEqual(view.width);
    }
  });
});
