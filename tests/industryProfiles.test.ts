import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import {
  areRequiredProductFieldsFilled,
  formatProductSpecs,
  getIndustryProfile,
  getPrimaryFieldLabel,
  INDUSTRY_KEYS,
  INDUSTRY_PROFILES,
  resolveIndustryKey,
  resolveProductFields,
} from '../src/config/industryProfiles';
import { getUnit } from '../src/config/units';
import { areCalculatorSpecsValid } from '../src/views/Estimates/CostCalculator/utils/costCalculatorMath';
import { mergeStarterRows } from '../src/views/Settings/industryStarterData';
import { EMPTY_APP_SETTINGS, resolveAppSettingsWithTenantFallback } from '../src/context/settingsDefaults';

const baseSpecs = { desc: 'منتج', chassis: '', length: '', width: '', height: '', notes: '', categoryId: '' };

describe('Phase 1: industry profiles & product spec fields', () => {
  it('treats a missing industry as the legacy trailers layout and unknown values the same way', () => {
    expect(resolveIndustryKey(undefined)).toBe('trailers');
    expect(resolveIndustryKey('bogus')).toBe('trailers');
    expect(resolveIndustryKey('carpentry')).toBe('carpentry');
    const legacy = resolveProductFields({});
    expect(legacy.map((f) => f.label)).toEqual(['الشاصية', 'الطول (م)', 'العرض (م)', 'الارتفاع (م)']);
    expect(legacy.every((f) => f.required)).toBe(true);
  });

  it('every profile defines all four slots and only trailers mentions chassis/trailer wording', () => {
    for (const key of INDUSTRY_KEYS) {
      const profile = INDUSTRY_PROFILES[key];
      expect(profile.productFields.map((f) => f.key)).toEqual(['chassis', 'length', 'width', 'height']);
      if (key !== 'trailers') {
        const serialized = JSON.stringify(profile);
        expect(serialized).not.toContain('شاص');
        expect(serialized).not.toContain('مقطور');
        expect(serialized).not.toContain('محاور');
      }
    }
  });

  it('applies per-tenant overrides on top of the industry defaults', () => {
    const fields = resolveProductFields({
      industry: 'aluminum',
      productFields: [
        { key: 'chassis', label: 'السلسلة', required: false },
        { key: 'height', enabled: false, required: true },
      ],
    });
    expect(fields[0]).toMatchObject({ key: 'chassis', label: 'السلسلة', required: false });
    expect(fields[1].label).toBe(getIndustryProfile('aluminum').productFields[1].label);
    // A disabled field can never stay required.
    expect(fields[3]).toMatchObject({ enabled: false, required: false });
  });

  it('names the unit of every length asked for', () => {
    for (const key of INDUSTRY_KEYS) {
      for (const f of INDUSTRY_PROFILES[key].productFields) {
        if (/^(الطول|العرض|الارتفاع|العمق)/.test(f.label) && f.enabled) expect(f.label).toMatch(/\((م|سم|مم)\)$/);
      }
    }
  });

  it('starts a blacksmith with common materials, unpriced and filed under a section', () => {
    const { masterMaterials, worksOf } = INDUSTRY_PROFILES.blacksmith.starter;
    expect(masterMaterials.length).toBeGreaterThanOrEqual(20);
    expect(masterMaterials.length).toBeLessThanOrEqual(30);
    expect(new Set(masterMaterials.map((m) => m.id)).size).toBe(masterMaterials.length);
    expect(new Set(masterMaterials.map((m) => m.name)).size).toBe(masterMaterials.length);
    for (const m of masterMaterials) {
      expect(m.defaultPrice).toBe(0);
      expect(getUnit(m.unitCode)?.labelAr).toBe(m.unit);
      expect(worksOf.some((w) => m.worksOfIds?.includes(w.id))).toBe(true);
      if (/^(أنبوب|ماسورة|زاوية)/.test(m.name)) expect(m.unitCode).toBe('m');
    }
  });

  it('formats specs with tenant labels, skipping empty, zero, disabled and print-hidden values', () => {
    const fields = resolveProductFields({ industry: 'contracting' });
    const item = { chassis: 'حي الأندلس', length: 120, width: 'م²', height: 3 };
    expect(formatProductSpecs(item, fields)).toBe('الموقع / المشروع: حي الأندلس | الكمية: 120 | الوحدة: م²');
    expect(formatProductSpecs({ chassis: 'X', length: 0 }, fields)).toBe('الموقع / المشروع: X');

    const noPrint = resolveProductFields({
      industry: 'contracting',
      productFields: [{ key: 'width', showInPrint: false }],
    });
    expect(formatProductSpecs(item, noPrint, { forPrint: true })).toBe(
      'الموقع / المشروع: حي الأندلس | الكمية: 120'
    );
    expect(getPrimaryFieldLabel(fields)).toBe('الموقع / المشروع');
    expect(
      getPrimaryFieldLabel(resolveProductFields({ industry: 'general', productFields: [{ key: 'chassis', enabled: false }] }))
    ).toBe('');
  });

  it('validates calculator specs against the tenant profile (legacy default unchanged)', () => {
    // Legacy trailers default still requires all four slots.
    expect(areCalculatorSpecsValid({ ...baseSpecs, chassis: 'ستيل', length: 12, width: 2.5, height: 1.8 })).toBe(true);
    expect(areCalculatorSpecsValid({ ...baseSpecs, chassis: 'ستيل', length: 12, width: 2.5, height: 0 })).toBe(false);

    // Carpentry has no required spec slot: the description alone is enough.
    const carpentry = resolveProductFields({ industry: 'carpentry' });
    expect(areCalculatorSpecsValid(baseSpecs, carpentry)).toBe(true);
    expect(areCalculatorSpecsValid({ ...baseSpecs, desc: '  ' }, carpentry)).toBe(false);

    // Aluminum requires its text "section type" slot.
    const aluminum = resolveProductFields({ industry: 'aluminum' });
    expect(areCalculatorSpecsValid(baseSpecs, aluminum)).toBe(false);
    expect(areCalculatorSpecsValid({ ...baseSpecs, chassis: 'سحاب' }, aluminum)).toBe(true);
    expect(areRequiredProductFieldsFilled({ chassis: 'سحاب' }, aluminum)).toBe(true);
  });

  it('merges starter rows idempotently without overwriting existing ids or names', () => {
    const existing = [
      { id: 'cat1', name: 'مقطورات سكنية' },
      { id: 'x', name: 'نوافذ' },
    ];
    const starter = INDUSTRY_PROFILES.aluminum.starter.estimateCategories;
    const merged = mergeStarterRows(existing, starter);
    expect(merged.slice(0, 2)).toEqual(existing);
    expect(merged.map((r) => r.name)).toEqual(['مقطورات سكنية', 'نوافذ', 'أبواب', 'واجهات']);
    expect(mergeStarterRows(merged, starter)).toEqual(merged);
  });
});

describe('Phase 1: neutral tenant branding defaults', () => {
  it('starts from empty company settings and falls back to the tenant registered name', () => {
    expect(JSON.stringify(EMPTY_APP_SETTINGS)).not.toContain('شمس');
    const resolved = resolveAppSettingsWithTenantFallback(null, {
      name: 'مؤسسة النور للألمنيوم',
      settings: { companyNameEn: 'Al-Noor Aluminum' },
    });
    expect(resolved.companyNameAr).toBe('مؤسسة النور للألمنيوم');
    expect(resolved.companyNameEn).toBe('Al-Noor Aluminum');
    expect(resolved.phones).toBe('');

    const saved = resolveAppSettingsWithTenantFallback(
      { ...EMPTY_APP_SETTINGS, companyNameAr: 'اسم محفوظ' },
      { name: 'اسم التسجيل' }
    );
    expect(saved.companyNameAr).toBe('اسم محفوظ');
  });

  it('keeps tenant-facing source files free of the Shams name and logo fallback', () => {
    const root = path.resolve(__dirname, '../src');
    const offenders: string[] = [];
    const walk = (dir: string) => {
      for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
        const full = path.join(dir, entry.name);
        if (entry.isDirectory()) {
          walk(full);
        } else if (/\.(tsx?|html)$/.test(entry.name)) {
          const content = fs.readFileSync(full, 'utf8');
          if (content.includes('شمس') || /كرفان|[A-Z]:\\{1,2}shams/i.test(content) || /assets\/shamsLogo/.test(content) || /Shams (Co|Metal|SaaS)/.test(content)) {
            offenders.push(path.relative(root, full));
          }
        }
      }
    };
    walk(root);
    expect(offenders).toEqual([]);
    const indexHtml = fs.readFileSync(path.resolve(__dirname, '../index.html'), 'utf8');
    expect(indexHtml).not.toContain('شمس');
  });
});

describe('Phase 1: compact spec display for narrow cells', () => {
  it('groups consecutive numeric fields as dimensions and keeps text fields labelled', async () => {
    const { getCompactProductSpecEntries } = await import('../src/config/industryProfiles');
    const trailers = resolveProductFields({});
    const legacy = getCompactProductSpecEntries({ chassis: 'X', length: 11, width: 2, height: 4 }, trailers);
    expect(legacy.map((e) => `${e.label}: ${e.value}`)).toEqual(['الشاصية: X', 'الأبعاد: 11×2×4']);
    expect(legacy[1].title).toBe('الطول (م) × العرض (م) × الارتفاع (م)');

    const contracting = resolveProductFields({ industry: 'contracting' });
    const c = getCompactProductSpecEntries({ chassis: 'موقع', length: 120, width: 'م²' }, contracting);
    expect(c.map((e) => `${e.label}: ${e.value}`)).toEqual(['الموقع / المشروع: موقع', 'الكمية: 120', 'الوحدة: م²']);
  });
});
