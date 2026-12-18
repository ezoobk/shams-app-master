import { describe, expect, it } from 'vitest';
import type { EditableEstimateItem, Estimate, WorkOrderItem, WorksOf } from '../src/types';
import { itemSections } from '../src/utils/itemSections';
import { applyWorkOrderQualityGuard } from '../src/views/Estimates/CostCalculator/utils/costCalculatorSaveHelpers';

const worksOf: WorksOf[] = [
  { id: 'cut', name: 'التقطيع' },
  { id: 'build', name: 'التجميع' },
  { id: 'paint', name: 'الدهان' },
  { id: 'fit', name: 'التركيب' },
];

describe('sections of a product', () => {
  it('follows every company section for products without their own list', () => {
    expect(itemSections({ materials: [] }, worksOf).map((s) => s.id)).toEqual(['cut', 'build', 'paint', 'fit']);
  });

  it('follows the template list and order, then sections still used by rows', () => {
    const sections = itemSections(
      { sectionIds: ['paint', 'cut', 'gone'], materials: [{ worksOf: 'cut' }, { worksOf: 'fit' }] },
      worksOf
    );
    expect(sections).toEqual([
      { id: 'paint', name: 'الدهان' },
      { id: 'cut', name: 'التقطيع' },
      { id: 'gone', name: 'قسم محذوف', isDeleted: true },
      { id: 'fit', name: 'التركيب' },
    ]);
  });
});

describe('saving a template product opened from a work order', () => {
  const base = {
    desc: 'باب',
    chassis: '',
    length: 90,
    width: 210,
    height: '',
    materials: [],
    sellPrice: 100,
    totalCost: 80,
    profitPercentage: 25,
    id: 'E1',
    date: '2026-12-01',
  };
  const editing = (over: Partial<EditableEstimateItem>): EditableEstimateItem => ({
    ...base,
    serialNumber: 'SN-1',
    ...over,
  });
  const saved = (over: Partial<Estimate>): Estimate => ({ ...base, ...over }) as Estimate;
  const woItem = (over: Partial<WorkOrderItem>): WorkOrderItem =>
    ({ ...base, serialNumber: 'SN-1', ...over }) as WorkOrderItem;

  it('adds a new stage as not done, drops a removed one and reopens a ready product', () => {
    const before = editing({
      sectionIds: ['cut', 'paint', 'fit'],
      mfgStatus: 'جاهز',
      status: 'جاهز',
      sectionStatuses: [
        { sectionId: 'cut', sectionName: 'التقطيع', isCompleted: true, completedAt: '2026-12-02' },
        { sectionId: 'paint', sectionName: 'الدهان', isCompleted: true, completedAt: '2026-12-03' },
        { sectionId: 'fit', sectionName: 'التركيب', isCompleted: true, completedAt: '2026-12-04' },
      ],
    });
    const after = saved({ sectionIds: ['cut', 'build', 'paint'] });
    const res = applyWorkOrderQualityGuard({
      asNew: false,
      editingEstimate: before,
      estimateData: after,
      finalWOItem: woItem({ ...before, sectionIds: after.sectionIds }),
      worksOf,
    });
    expect(res.addedSectionNames).toEqual(['التجميع']);
    expect(res.droppedSectionNames).toEqual(['التركيب']);
    expect(res.finalWOItem.sectionStatuses?.map((s) => [s.sectionId, s.isCompleted])).toEqual([
      ['cut', true],
      ['build', false],
      ['paint', true],
    ]);
    expect(res.finalWOItem.mfgStatus).toBe('قيد التصنيع');
  });

  it('marks only the template stages done for a ready product without statuses', () => {
    const before = editing({ sectionIds: ['cut', 'fit'], mfgStatus: 'جاهز', status: 'جاهز' });
    const after = saved({ sectionIds: ['cut', 'fit'] });
    const res = applyWorkOrderQualityGuard({
      asNew: false,
      editingEstimate: before,
      estimateData: after,
      finalWOItem: woItem({ ...before }),
      worksOf,
    });
    expect(res.finalWOItem.sectionStatuses?.map((s) => s.sectionId)).toEqual(['cut', 'fit']);
    expect(res.finalWOItem.sectionStatuses?.every((s) => s.isCompleted)).toBe(true);
    expect(res.addedSectionNames).toEqual([]);
    expect(res.finalWOItem.mfgStatus).toBe('جاهز');
  });

  it('keeps the old behaviour for products without their own list', () => {
    const before = editing({ mfgStatus: 'جاهز', status: 'جاهز' });
    const res = applyWorkOrderQualityGuard({
      asNew: false,
      editingEstimate: before,
      estimateData: saved({}),
      finalWOItem: woItem({ ...before }),
      worksOf,
    });
    expect(res.finalWOItem.sectionStatuses?.map((s) => s.sectionId)).toEqual(['cut', 'build', 'paint', 'fit']);
  });
});
