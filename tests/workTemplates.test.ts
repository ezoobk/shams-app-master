import { describe, expect, it } from 'vitest';
import type { MasterItem, WorkTemplate, WorksOf } from '../src/types';
import {
  copyTemplateName,
  finalizeTemplate,
  isTemplateNameTaken,
  moveInArray,
  newTemplateSection,
  pruneTemplateSections,
  toggleTemplateItem,
} from '../src/views/WorkTemplates/workTemplateUtils';

const worksOf: WorksOf[] = [
  { id: 'carp', name: 'نجارة', orderIndex: 0 },
  { id: 'paint', name: 'دهان', orderIndex: 1 },
];
const masterItems: MasterItem[] = [
  { id: 'doors', worksOfId: 'carp', name: 'الضلف', orderIndex: 1 },
  { id: 'body', worksOfId: 'carp', name: 'الجسم', orderIndex: 0 },
  { id: 'coat', worksOfId: 'paint', name: 'الطلاء', orderIndex: 0 },
];

const kitchen = (over: Partial<WorkTemplate> = {}): WorkTemplate => ({
  id: 'T1',
  name: 'مطبخ',
  sections: [
    { worksOfId: 'carp', items: [{ masterItemId: 'body', defaultMaterialId: 'mdf', defaultQty: 4 }] },
    { worksOfId: 'paint', items: [] },
  ],
  version: 3,
  ...over,
});

describe('work templates', () => {
  it('adds a section with all its library items in library order', () => {
    expect(newTemplateSection('carp', masterItems).items.map((i) => i.masterItemId)).toEqual(['body', 'doors']);
  });

  it('toggles items while keeping library order and existing defaults', () => {
    const section = { worksOfId: 'carp', items: [{ masterItemId: 'doors', defaultMaterialId: 'oak', defaultQty: 2 }] };
    const on = toggleTemplateItem(section, 'body', masterItems);
    expect(on.items.map((i) => i.masterItemId)).toEqual(['body', 'doors']);
    expect(on.items[1].defaultMaterialId).toBe('oak');
    expect(toggleTemplateItem(on, 'doors', masterItems).items.map((i) => i.masterItemId)).toEqual(['body']);
  });

  it('drops sections and items removed from the library', () => {
    const pruned = pruneTemplateSections(
      [
        { worksOfId: 'carp', items: [{ masterItemId: 'body' }, { masterItemId: 'gone' }] },
        { worksOfId: 'removed', items: [] },
      ],
      worksOf,
      masterItems
    );
    expect(pruned).toEqual([{ worksOfId: 'carp', items: [{ masterItemId: 'body' }] }]);
  });

  it('bumps the version only when the structure changes', () => {
    const original = kitchen();
    expect(finalizeTemplate({ ...original, name: 'مطبخ حديث' }, original, worksOf, masterItems).version).toBe(3);
    const reordered = { ...original, sections: moveInArray(original.sections, 0, 'down') };
    expect(finalizeTemplate(reordered, original, worksOf, masterItems).version).toBe(4);
    const newQty = kitchen({ sections: [{ worksOfId: 'carp', items: [{ masterItemId: 'body', defaultMaterialId: 'mdf', defaultQty: 5 }] }] });
    expect(finalizeTemplate(newQty, original, worksOf, masterItems).version).toBe(4);
    expect(finalizeTemplate(original, undefined, worksOf, masterItems).version).toBe(1);
  });

  it('clears the quantity of an item without a default material', () => {
    const draft = kitchen({ sections: [{ worksOfId: 'carp', items: [{ masterItemId: 'body', defaultMaterialId: '', defaultQty: 7 }] }] });
    const saved = finalizeTemplate(draft, undefined, worksOf, masterItems);
    expect(saved.sections[0].items[0]).toEqual({ masterItemId: 'body', defaultMaterialId: null, defaultQty: 0 });
  });

  it('names copies without clashing', () => {
    expect(copyTemplateName('مطبخ', ['مطبخ'])).toBe('مطبخ (نسخة)');
    expect(copyTemplateName('مطبخ', ['مطبخ', 'مطبخ (نسخة)'])).toBe('مطبخ (نسخة 2)');
    expect(isTemplateNameTaken(' مطبخ ', [kitchen()])).toBe(true);
    expect(isTemplateNameTaken('مطبخ', [kitchen()], 'T1')).toBe(false);
  });
});
