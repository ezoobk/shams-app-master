import { describe, expect, it } from 'vitest';
import {
  activeMaterials,
  autoLinkMaterial,
  cleanMaterialCode,
  lastPurchases,
  linkPurchaseLine,
  materialCodeOwner,
  materialNamed,
  purchasableMaterials,
  sameUnit,
  unlinkPurchaseLine,
} from '../src/config/materialDetails';
import type { MasterMaterial, PurchaseInvoice, PurchaseItem } from '../src/types';

const mat = (id: string | number, name: string, over: Partial<MasterMaterial> = {}): MasterMaterial => ({ id, name, unit: 'متر', defaultPrice: 12, ...over });
const line = (over: Partial<PurchaseItem> = {}): PurchaseItem => ({ id: 'L1', itemName: '', qty: 1, unit: 'قطعة', unitPrice: 0, totalPrice: 0, ...over });
const steel = mat(1, 'حديد زاوية');

describe('material codes', () => {
  it('reads Arabic digits and extra spaces as a scanner would send them', () => {
    expect(cleanMaterialCode(' ٦٢٢١  a ')).toBe('6221 a');
    expect(cleanMaterialCode('  ')).toBeNull();
  });

  it('finds the other material with the same code, never the material itself', () => {
    const all = [mat('1.0', 'أ', { code: 'X1' }), mat(2, 'ب', { barcode: '55' })];
    expect(materialCodeOwner({ id: 1, code: 'x1' }, all)).toBeNull();
    expect(materialCodeOwner({ id: 3, code: 'x1' }, all)).toMatchObject({ field: 'code', owner: { name: 'أ' } });
    expect(materialCodeOwner({ id: 3, barcode: '٥٥' }, all)?.field).toBe('barcode');
    expect(materialCodeOwner({ id: 3 }, all)).toBeNull();
  });
});

describe('materials offered', () => {
  const all = [steel, mat(2, 'موقوفة', { isActive: false }), mat(3, 'باب', { kind: 'kit' })];
  it('leaves out stopped ones, and composites on purchases', () => {
    expect(activeMaterials(all).map((m) => m.id)).toEqual([1, 3]);
    expect(purchasableMaterials(all).map((m) => m.id)).toEqual([1]);
  });

  it('matches a whole name, and none when two materials share it', () => {
    expect(materialNamed('  حديد   زاوية ', all)?.id).toBe(1);
    expect(materialNamed('حديد', all)).toBeNull();
    expect(materialNamed('باب', all)).toBeNull();
    expect(materialNamed('حديد زاوية', [...all, mat(4, 'حديد زاوية')])).toBeNull();
  });
});

describe('purchase lines and materials', () => {
  it('takes the name, unit and price of the material, and keeps a price already written', () => {
    expect(linkPurchaseLine(line({ itemName: 'x', qty: 3 }), steel)).toMatchObject({ materialId: '1', itemName: 'حديد زاوية', unit: 'متر', unitPrice: 12, totalPrice: 36 });
    expect(linkPurchaseLine(line({ qty: 2 }), steel, 10.5)).toMatchObject({ unitPrice: 10.5, totalPrice: 21 });
    expect(linkPurchaseLine(line({ qty: 2, unitPrice: 9 }), steel, 10.5)).toMatchObject({ unitPrice: 9, totalPrice: 18 });
  });

  it('goes back to an expense with what is written on it', () => {
    const linked = linkPurchaseLine(line({ qty: 2 }), steel);
    expect(unlinkPurchaseLine(linked)).toEqual({ ...linked, materialId: undefined });
    expect('materialId' in unlinkPurchaseLine(linked)).toBe(false);
  });

  it('links by name only when the quantity keeps its meaning', () => {
    const typed = (over: Partial<PurchaseItem> = {}) => autoLinkMaterial(line({ itemName: 'حديد زاوية', ...over }), [steel])?.id ?? null;
    expect(typed()).toBe(1);
    expect(typed({ unit: 'م ط', qty: 6 })).toBe(1);
    expect(typed({ unit: 'لوح', qty: 6 })).toBeNull();
    expect(typed({ qty: 6 })).toBeNull();
    expect(typed({ materialId: '9' })).toBeNull();
  });

  it('compares units however they are spelled', () => {
    expect(sameUnit('متر مربع', 'م2')).toBe(true);
    expect(sameUnit('ربطة', 'ربطة ')).toBe(true);
    expect(sameUnit('ربطة', 'متر')).toBe(false);
  });

  it('knows the last finished purchase of each material', () => {
    const inv = (id: string, date: string, unitPrice: number, over: Partial<PurchaseInvoice> = {}): PurchaseInvoice =>
      ({ id, date, supplierName: id, items: [line({ materialId: '1', unitPrice })], total: 0, discount: 0, netTotal: 0, status: 'completed', ...over }) as PurchaseInvoice;
    const last = lastPurchases([inv('B', '2026-02-01', 11), inv('A', '2026-01-01', 10), inv('C', '2026-03-01', 99, { status: 'draft' }), inv('D', '2026-04-01', 0)]);
    expect(last.get('1')).toEqual({ price: 11, date: '2026-02-01', supplierName: 'B' });
  });
});
