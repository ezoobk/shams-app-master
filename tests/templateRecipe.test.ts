import { describe, expect, it } from 'vitest';
import type { EstimateMaterial, MasterItem, MasterMaterial, WorkTemplate, WorksOf } from '../src/types';
import {
  addItemsToTemplate,
  applyRecipeUpdate,
  buildTemplateMaterials,
  defaultRecipeChoices,
  diffRecipe,
  isRecipeDiffEmpty,
  librarySectionRows,
  type RecipeLibrary,
} from '../src/views/Estimates/CostCalculator/utils/templateRecipe';

const worksOf: WorksOf[] = [
  { id: 'cut', name: 'التقطيع' },
  { id: 'paint', name: 'الدهان' },
  { id: 'fit', name: 'التركيب' },
];
const masterItems: MasterItem[] = [
  { id: 'body', worksOfId: 'cut', name: 'الهيكل', orderIndex: 0 },
  { id: 'doors', worksOfId: 'cut', name: 'الضلف', orderIndex: 1 },
  { id: 'coat', worksOfId: 'paint', name: 'الطلاء', orderIndex: 0 },
  { id: 'site', worksOfId: 'fit', name: 'تركيب بالموقع', orderIndex: 0 },
];
const masterMaterials: MasterMaterial[] = [
  { id: 'mdf', name: 'لوح MDF 18 مم', shortName: 'MDF 18', defaultPrice: 95, unit: 'لوح' },
  { id: 'lacquer', name: 'ورنيش', defaultPrice: 40, unit: 'لتر' },
];
const lib: RecipeLibrary = { worksOf, masterItems, masterMaterials };

const v1: WorkTemplate = {
  id: 'T',
  name: 'مطبخ',
  version: 1,
  sections: [
    { worksOfId: 'cut', items: [{ masterItemId: 'body', defaultMaterialId: 'mdf', defaultQty: 6 }, { masterItemId: 'doors' }] },
    { worksOfId: 'paint', items: [{ masterItemId: 'coat' }] },
  ],
};

const fill = (rows: EstimateMaterial[], item: string, name: string, qty: number) =>
  rows.map((r) => (r.itemName === item ? { ...r, name, qty, price: 10 } : r));

describe('estimates from work templates', () => {
  it('builds rows for template items only, with default materials', () => {
    const rows = buildTemplateMaterials(v1, lib);
    expect(rows.map((r) => `${r.worksOf}/${r.itemName}`)).toEqual(['cut/الهيكل', 'cut/الضلف', 'paint/الطلاء']);
    expect(rows[0]).toMatchObject({ name: 'MDF 18', fullName: 'لوح MDF 18 مم', qty: 6, price: 95, unit: 'لوح', masterId: 'mdf' });
    expect(rows[1]).toMatchObject({ name: '', qty: 0, masterId: null });
  });

  it('adds every library item of a hand-picked section', () => {
    expect(librarySectionRows('cut', lib).map((r) => r.itemName)).toEqual(['الهيكل', 'الضلف']);
  });

  it('finds nothing to change against the same version', () => {
    const rows = buildTemplateMaterials(v1, lib);
    expect(isRecipeDiffEmpty(diffRecipe(rows, ['cut', 'paint'], v1, lib))).toBe(true);
  });

  it('merges a newer version without touching filled rows', () => {
    let rows = buildTemplateMaterials(v1, lib);
    rows = fill(rows, 'الطلاء', 'ورنيش خاص', 3);
    const v2: WorkTemplate = {
      ...v1,
      version: 2,
      sections: [
        { worksOfId: 'cut', items: [{ masterItemId: 'body', defaultMaterialId: 'mdf', defaultQty: 8 }] },
        { worksOfId: 'fit', items: [{ masterItemId: 'site' }] },
        { worksOfId: 'paint', items: [{ masterItemId: 'coat', defaultMaterialId: 'lacquer', defaultQty: 2 }] },
      ],
    };
    const diff = diffRecipe(rows, ['cut', 'paint'], v2, lib);
    expect(diff.addedSections).toEqual(['fit']);
    expect(diff.addedItems).toEqual([{ worksOfId: 'fit', itemName: 'تركيب بالموقع' }]);
    expect(diff.removedEmptyRows.map((r) => r.itemName)).toEqual(['الضلف']);
    expect(diff.removedFilledRows).toEqual([]);
    expect(diff.refreshedRows).toEqual([]); // the body row is filled (qty 6) and the coat row is filled by hand
    expect(diff.orderChanged).toBe(false);

    const merged = applyRecipeUpdate(rows, ['cut', 'paint'], v2, lib, defaultRecipeChoices(diff));
    expect(merged.sectionIds).toEqual(['cut', 'fit', 'paint']);
    expect(merged.materials.map((r) => r.itemName)).toEqual(['الهيكل', 'تركيب بالموقع', 'الطلاء']);
    expect(merged.materials.find((r) => r.itemName === 'الهيكل')?.qty).toBe(6);
    expect(merged.materials.find((r) => r.itemName === 'الطلاء')?.name).toBe('ورنيش خاص');
  });

  it('gives empty rows the new defaults and asks about filled rows the template dropped', () => {
    let rows = buildTemplateMaterials(v1, lib);
    rows = fill(rows, 'الضلف', 'خشب زان', 2);
    const v2: WorkTemplate = {
      ...v1,
      version: 2,
      sections: [
        { worksOfId: 'paint', items: [{ masterItemId: 'coat', defaultMaterialId: 'lacquer', defaultQty: 2 }] },
        { worksOfId: 'cut', items: [{ masterItemId: 'body', defaultMaterialId: 'mdf', defaultQty: 6 }] },
      ],
    };
    const diff = diffRecipe(rows, ['cut', 'paint'], v2, lib);
    expect(diff.refreshedRows.map((r) => r.itemName)).toEqual(['الطلاء']);
    expect(diff.removedFilledRows.map((r) => r.itemName)).toEqual(['الضلف']);
    expect(diff.orderChanged).toBe(true);

    const keep = applyRecipeUpdate(rows, ['cut', 'paint'], v2, lib, defaultRecipeChoices(diff));
    expect(keep.sectionIds).toEqual(['paint', 'cut']);
    expect(keep.materials.map((r) => r.itemName)).toEqual(['الطلاء', 'الهيكل', 'الضلف']);
    expect(keep.materials[0]).toMatchObject({ name: 'ورنيش', qty: 2, price: 40 });

    const drop = applyRecipeUpdate(rows, ['cut', 'paint'], v2, lib, {
      ...defaultRecipeChoices(diff),
      dropFilledRowIds: new Set([diff.removedFilledRows[0].rowId]),
    });
    expect(drop.materials.map((r) => r.itemName)).toEqual(['الطلاء', 'الهيكل']);
  });

  it('keeps sections outside the template unless the user drops them', () => {
    const rows = [...buildTemplateMaterials(v1, lib), ...librarySectionRows('fit', lib)];
    const emptyDiff = diffRecipe(rows, ['cut', 'paint', 'fit'], v1, lib);
    expect(emptyDiff.sectionsNotInTemplate).toEqual([{ worksOfId: 'fit', filledCount: 0 }]);
    expect(applyRecipeUpdate(rows, ['cut', 'paint', 'fit'], v1, lib, defaultRecipeChoices(emptyDiff)).sectionIds).toEqual([
      'cut',
      'paint',
      'fit',
    ]);
    const dropped = applyRecipeUpdate(rows, ['cut', 'paint', 'fit'], v1, lib, {
      dropFilledRowIds: new Set(),
      keepSectionIds: new Set(),
    });
    expect(dropped.sectionIds).toEqual(['cut', 'paint']);
    expect(dropped.materials.some((r) => r.worksOf === 'fit')).toBe(false);

    const filled = fill(rows, 'تركيب بالموقع', 'أجرة تركيب', 1);
    const diff = diffRecipe(filled, ['cut', 'paint', 'fit'], v1, lib);
    const merged = applyRecipeUpdate(filled, ['cut', 'paint', 'fit'], v1, lib, defaultRecipeChoices(diff));
    expect(merged.sectionIds).toEqual(['cut', 'paint', 'fit']);
    expect(merged.materials.some((r) => r.name === 'أجرة تركيب')).toBe(true);
  });

  it('keeps free rows the user typed in a template section', () => {
    const rows = [
      ...buildTemplateMaterials(v1, lib),
      { id: 'free', itemName: 'مقابض خاصة', name: 'مقبض', qty: 4, price: 5, worksOf: 'cut', unit: 'قطعة' },
    ];
    const diff = diffRecipe(rows, ['cut', 'paint'], v1, lib);
    expect(isRecipeDiffEmpty(diff)).toBe(true);
    const merged = applyRecipeUpdate(rows, ['cut', 'paint'], v1, lib, defaultRecipeChoices(diff));
    expect(merged.materials.some((r) => r.id === 'free')).toBe(true);
  });

  it('adds items typed in an estimate to its template with the row material as default', () => {
    const library: MasterItem[] = [...masterItems, { id: 'I9', worksOfId: 'cut', name: 'رفوف' }];
    const rows: EstimateMaterial[] = [
      { id: 1, itemName: 'رفوف', name: 'MDF 18', masterId: 'mdf', qty: 3, price: 95, worksOf: 'cut' },
    ];
    const next = addItemsToTemplate(v1, [{ worksOfId: 'cut', name: 'رفوف' }], rows, library);
    expect(next.version).toBe(2);
    expect(next.sections[0].items.at(-1)).toEqual({ masterItemId: 'I9', defaultMaterialId: 'mdf', defaultQty: 3 });
    // Already there, or in a section the template does not have: nothing changes.
    expect(addItemsToTemplate(next, [{ worksOfId: 'cut', name: 'رفوف' }], rows, library)).toBe(next);
    expect(addItemsToTemplate(v1, [{ worksOfId: 'fit', name: 'تركيب بالموقع' }], rows, library)).toBe(v1);
  });
});
