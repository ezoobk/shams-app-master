import { describe, expect, it } from 'vitest';
import {
  CompositeMaterialError,
  computeCompositeCosts,
  explodeComposite,
  findCompositesUsing,
  normalizeComponents,
  recipeParts,
  withCompositeCosts,
} from '../src/config/compositeMaterials';

const base = [
  { id: 'wheel', name: 'عجلة', defaultPrice: 2.5 },
  { id: 'lock', name: 'قفل', defaultPrice: 12 },
  { id: 'rubber', name: 'مطاط', defaultPrice: 1.2 },
];

describe('semi-finished materials', () => {
  const semi = { id: 'frame', name: 'إطار', kind: 'semi', yieldQty: 2, components: [{ materialId: 'wheel', qty: 4 }, { materialId: 'set', qty: 1 }] };
  const set = { id: 'set', name: 'طقم', kind: 'kit', components: [{ materialId: 'lock', qty: 1 }] };
  const list = [...base, set, semi];
  it('leave stock as themselves, and take their parts when made', () => {
    expect([...explodeComposite(list, 'frame', 3)]).toEqual([['frame', 3]]);
    expect(Object.fromEntries(recipeParts(list, 'frame', 3))).toEqual({ wheel: 6, lock: 1.5 });
  });
});

describe('composite materials', () => {
  it('rolls up a kit cost from its components and yield', () => {
    const kit = {
      id: 'kit',
      name: 'طقم سحاب',
      kind: 'kit',
      components: [
        { materialId: 'wheel', qty: 4 },
        { materialId: 'lock', qty: 1 },
        { materialId: 'rubber', qty: 3 },
      ],
      yieldQty: 1,
    };
    expect(computeCompositeCosts([...base, kit]).get('kit')).toBe(25.6);
    expect(computeCompositeCosts([...base, { ...kit, yieldQty: 2 }]).get('kit')).toBe(12.8);
  });

  it('supports nested kits and flattens them for inventory', () => {
    const inner = { id: 'inner', name: 'داخلي', kind: 'kit', components: [{ materialId: 'wheel', qty: 2 }] };
    const outer = {
      id: 'outer',
      name: 'خارجي',
      kind: 'kit',
      components: [
        { materialId: 'inner', qty: 3 },
        { materialId: 'lock', qty: 1 },
      ],
    };
    const all = [...base, inner, outer];
    expect(computeCompositeCosts(all).get('outer')).toBe(27);
    expect(Object.fromEntries(explodeComposite(all, 'outer', 2))).toEqual({ wheel: 12, lock: 2 });
  });

  it('rejects cycles, missing components, empty kits and deep nesting', () => {
    const a = { id: 'a', name: 'أ', kind: 'kit', components: [{ materialId: 'b', qty: 1 }] };
    const b = { id: 'b', name: 'ب', kind: 'kit', components: [{ materialId: 'a', qty: 1 }] };
    expect(() => computeCompositeCosts([a, b])).toThrow(CompositeMaterialError);
    expect(() => computeCompositeCosts([{ id: 'x', name: 'س', kind: 'kit', components: [{ materialId: 'ghost', qty: 1 }] }])).toThrow(/غير موجود/);
    expect(() => computeCompositeCosts([{ id: 'x', name: 'س', kind: 'kit', components: [] }])).toThrow(/مكوّن واحد/);
    const chain = [
      ...base,
      { id: 'k1', kind: 'kit', components: [{ materialId: 'wheel', qty: 1 }] },
      { id: 'k2', kind: 'kit', components: [{ materialId: 'k1', qty: 1 }] },
      { id: 'k3', kind: 'kit', components: [{ materialId: 'k2', qty: 1 }] },
    ];
    expect(() => computeCompositeCosts(chain)).not.toThrow();
    expect(() => computeCompositeCosts([...chain, { id: 'k4', kind: 'kit', components: [{ materialId: 'k3', qty: 1 }] }])).toThrow(/مستويات/);
  });

  it('normalizes components, finds users and refreshes local prices', () => {
    expect(normalizeComponents([{ materialId: 'a', qty: 1 }, { materialId: 'a', qty: '2' }, { materialId: '', qty: 1 }, { materialId: 'b', qty: 0 }])).toEqual([
      { materialId: 'a', qty: 3 },
    ]);
    const kit = { id: 'kit', name: 'طقم', kind: 'kit', defaultPrice: 0, components: [{ materialId: 'lock', qty: 2 }] };
    expect(findCompositesUsing([...base, kit], ['lock'])).toEqual([{ id: 'kit', name: 'طقم' }]);
    expect(findCompositesUsing([...base, kit], ['lock', 'kit'])).toEqual([]);
    const refreshed = withCompositeCosts([...base, kit]);
    expect(refreshed.find((m) => m.id === 'kit')?.defaultPrice).toBe(24);
    const unchanged = [...base];
    expect(withCompositeCosts(unchanged)).toBe(unchanged);
  });
});
