import { describe, expect, it } from 'vitest';
import type { Estimate, EstimateMaterial, MasterItem, WorkOrder, WorkTemplate, WorksOf } from '../src/types';
import { INDUSTRY_KEYS, INDUSTRY_PROFILES } from '../src/config/industryProfiles';
import { mergeStarterCatalog, type StarterCatalog } from '../src/views/Settings/industryStarterData';
import { templateFromEstimate } from '../src/views/Estimates/CostCalculator/utils/templateRecipe';
import { filterAndSortEstimates, NO_TEMPLATE_FILTER } from '../src/views/Estimates/utils/estimatesViewHelpers';
import {
  filterWorkOrdersByTemplate,
  leadTimeByTemplate,
  NO_TEMPLATE_REPORT_FILTER,
} from '../src/views/Reports/reportUtils';

const empty: StarterCatalog = {
  estimateCategories: [],
  masterMaterials: [],
  worksOf: [],
  masterItems: [],
  workTemplates: [],
};

describe('starter work templates', () => {
  it('every industry template points at its own starter rows', () => {
    for (const key of INDUSTRY_KEYS) {
      const { starter } = INDUSTRY_PROFILES[key];
      expect(starter.workTemplates.length).toBeGreaterThan(0);
      for (const t of starter.workTemplates) {
        if (t.categoryId) expect(starter.estimateCategories.some((c) => c.id === t.categoryId)).toBe(true);
        for (const sec of t.sections) {
          expect(starter.worksOf.some((w) => w.id === sec.worksOfId)).toBe(true);
          for (const it of sec.items) {
            const item = starter.masterItems.find((m) => m.id === it.masterItemId);
            expect(item?.worksOfId).toBe(sec.worksOfId);
            if (it.defaultMaterialId != null) {
              expect(starter.masterMaterials.some((m) => m.id === it.defaultMaterialId)).toBe(true);
            }
          }
        }
      }
    }
  });

  it('loads into an empty company as is, and loading twice changes nothing', () => {
    const starter = INDUSTRY_PROFILES.carpentry.starter;
    const once = mergeStarterCatalog(empty, starter);
    expect(once.workTemplates.map((t) => t.name)).toEqual(['مطبخ', 'غرفة نوم', 'باب داخلي']);
    expect(once.workTemplates.map((t) => t.orderIndex)).toEqual([1, 2, 3]);
    expect(mergeStarterCatalog(once, starter)).toEqual(once);
  });

  it('points templates at the company rows that already carry the same names', () => {
    const starter = INDUSTRY_PROFILES.carpentry.starter;
    const existing: StarterCatalog = {
      ...empty,
      estimateCategories: [{ id: 'C1', name: 'مطابخ' }],
      masterMaterials: [{ id: 'M1', name: 'ألواح خشب', defaultPrice: 90 }],
      worksOf: [{ id: 'W1', name: 'التقطيع' }],
      masterItems: [{ id: 'I1', worksOfId: 'W1', name: 'تقطيع الألواح' }],
      workTemplates: [{ id: 'T0', name: 'باب داخلي', sections: [], orderIndex: 4 }],
    };
    const merged = mergeStarterCatalog(existing, starter);
    expect(merged.worksOf.filter((w) => w.name === 'التقطيع')).toHaveLength(1);
    expect(merged.masterItems.filter((i) => i.name === 'تقطيع الألواح')).toHaveLength(1);
    const kitchen = merged.workTemplates.find((t) => t.name === 'مطبخ')!;
    expect(kitchen.categoryId).toBe('C1');
    expect(kitchen.sections[0]).toEqual({
      worksOfId: 'W1',
      items: [{ masterItemId: 'I1', defaultMaterialId: 'M1', defaultQty: 1 }],
    });
    expect(kitchen.orderIndex).toBe(5);
    // A template name already in use is left alone.
    expect(merged.workTemplates.filter((t) => t.name === 'باب داخلي')).toEqual([existing.workTemplates[0]]);
  });
});

describe('save an estimate as a template', () => {
  const worksOf: WorksOf[] = [
    { id: 'cut', name: 'التقطيع' },
    { id: 'build', name: 'التجميع' },
    { id: 'paint', name: 'الدهان' },
  ];
  const masterItems: MasterItem[] = [
    { id: 'I1', worksOfId: 'cut', name: 'الهيكل' },
    { id: 'I2', worksOfId: 'cut', name: 'الضلف' },
    { id: 'I3', worksOfId: 'build', name: 'التجميع' },
    { id: 'I4', worksOfId: 'paint', name: 'الورنيش' },
  ];
  const lib = { worksOf, masterItems, masterMaterials: [] };
  const rows: EstimateMaterial[] = [
    { id: 1, worksOf: 'cut', itemName: 'الهيكل', name: 'MDF', masterId: 'mdf', qty: 6, price: 95 },
    { id: 2, worksOf: 'cut', itemName: 'الضلف', name: '', qty: 0, price: 0 },
    { id: 3, worksOf: 'build', itemName: 'التجميع', name: '', qty: 0, price: 0 },
    { id: 4, worksOf: 'paint', itemName: 'الورنيش', name: 'ورنيش', masterId: 'v', qty: 2, price: 30 },
    { id: 5, worksOf: 'paint', itemName: 'بند حر', name: 'شيء', qty: 1, price: 5 },
  ];
  const base = { id: 'T1', name: ' مطبخ ', categoryId: 'C1', profitPercentage: 25, orderIndex: 3, lib };

  it('keeps only filled sections and items for an estimate without a template', () => {
    const t = templateFromEstimate({ ...base, materials: rows, sectionIds: null });
    expect(t).toMatchObject({ name: 'مطبخ', categoryId: 'C1', defaultProfitPercentage: 25, version: 1, orderIndex: 3 });
    expect(t.sections).toEqual([
      { worksOfId: 'cut', items: [{ masterItemId: 'I1', defaultMaterialId: 'mdf', defaultQty: 6 }] },
      { worksOfId: 'paint', items: [{ masterItemId: 'I4', defaultMaterialId: 'v', defaultQty: 2 }] },
    ]);
  });

  it('keeps the section list, order and empty library items of a template estimate', () => {
    const t = templateFromEstimate({ ...base, materials: rows, sectionIds: ['paint', 'cut', 'build'] });
    expect(t.sections.map((s) => s.worksOfId)).toEqual(['paint', 'cut', 'build']);
    expect(t.sections[1].items).toEqual([
      { masterItemId: 'I1', defaultMaterialId: 'mdf', defaultQty: 6 },
      { masterItemId: 'I2' },
    ]);
    expect(t.sections[2].items).toEqual([{ masterItemId: 'I3' }]);
  });
});

describe('filtering by template', () => {
  const est = (id: string, templateId?: string) => ({ id, desc: id, templateId }) as unknown as Estimate;
  const filters = { searchTerm: '', filterCategory: '', filterDesc: '', filterLength: '', filterWidth: '', filterHeight: '', sortBy: 'date' };

  it('filters the estimates list by template or by none', () => {
    const list = [est('1', 'T1'), est('2'), est('3', 'T2')];
    expect(filterAndSortEstimates(list, { ...filters, filterTemplate: 'T1' }).map((e) => e.id)).toEqual(['1']);
    expect(filterAndSortEstimates(list, { ...filters, filterTemplate: NO_TEMPLATE_FILTER }).map((e) => e.id)).toEqual(['2']);
    expect(filterAndSortEstimates(list, filters)).toHaveLength(3);
  });

  const wo = (id: string, date: string, items: Array<Record<string, unknown>>) =>
    ({ id, date, items }) as unknown as WorkOrder;
  const orders = [
    wo('W1', '2026-12-01', [
      { serialNumber: 'A', templateId: 'K', mfgStatus: 'جاهز', completionDays: 10 },
      { serialNumber: 'B', mfgStatus: 'قيد التصنيع' },
    ]),
    wo('W2', '2026-12-02', [{ serialNumber: 'C', templateId: 'K', mfgStatus: 'جاهز', completionDays: 6 }]),
    wo('W3', '2026-12-03', [{ serialNumber: 'D', templateId: 'D', mfgStatus: 'جاهز', completionDays: 2 }]),
  ];
  const templates: WorkTemplate[] = [
    { id: 'K', name: 'مطبخ', sections: [] },
    { id: 'D', name: 'باب', sections: [] },
  ];

  it('narrows work orders to one template and drops orders left empty', () => {
    expect(filterWorkOrdersByTemplate(orders, 'K').map((w) => [w.id, w.items.length])).toEqual([
      ['W1', 1],
      ['W2', 1],
    ]);
    expect(filterWorkOrdersByTemplate(orders, NO_TEMPLATE_REPORT_FILTER).map((w) => w.id)).toEqual(['W1']);
    expect(filterWorkOrdersByTemplate(orders, '')).toHaveLength(3);
  });

  it('averages the lead time of ready items per template', () => {
    expect(leadTimeByTemplate(orders, templates, '2026-12-01', '2026-12-31')).toEqual([
      { id: 'K', name: 'مطبخ', readyCount: 2, inProgressCount: 0, avgDays: 8 },
      { id: 'D', name: 'باب', readyCount: 1, inProgressCount: 0, avgDays: 2 },
      { id: NO_TEMPLATE_REPORT_FILTER, name: 'بدون قالب', readyCount: 0, inProgressCount: 1, avgDays: null },
    ]);
  });
});
