import { describe, it, expect } from 'vitest';
import {
  applyFeatureOverrides,
  featureLockedMessageAr,
  FEATURE_KEYS,
  FEATURE_LABELS_AR,
  normalizeFeatureOverrides,
  resolveTableFeature,
  resolveViewFeature,
  SELLABLE_FEATURES,
} from '../src/config/featureMap';

const STARTER = ['core', 'estimates', 'work_orders', 'invoices', 'purchases', 'customers', 'suppliers', 'reports'];

describe('Phase 2: shared feature map', () => {
  it('maps module tables to their feature and leaves shared reference data ungated', () => {
    // People, shifts and punches come with attendance; payroll tables stay with full HR.
    expect(resolveTableFeature('hr_employees')).toBe('attendance');
    expect(resolveTableFeature('hr_attendance_logs')).toBe('attendance');
    expect(resolveTableFeature('hr_payroll_records')).toBe('hr');
    expect(resolveTableFeature('pos_layouts')).toBe('pos');
    // Work templates were removed; their kept table reads with estimates.
    expect(resolveTableFeature('work_templates')).toBe('estimates');
    expect(resolveTableFeature('hr_payroll_runs')).toBe('hr');
    expect(resolveTableFeature('shipping_orders')).toBe('shipping');
    expect(resolveTableFeature('drivers')).toBe('shipping');
    expect(resolveTableFeature('estimates')).toBe('estimates');
    expect(resolveTableFeature('estimate_categories')).toBe('estimates');
    expect(resolveTableFeature('work_orders')).toBe('work_orders');
    expect(resolveTableFeature('invoices')).toBe('invoices');
    expect(resolveTableFeature('deleted_invoices')).toBe('invoices');
    expect(resolveTableFeature('purchase_invoices')).toBe('purchases');
    for (const core of ['customers', 'suppliers', 'materials', 'works', 'letters', 'users', 'settings']) {
      expect(resolveTableFeature(core)).toBeNull();
    }
  });

  it('every starter table/view stays reachable on the starter plan', () => {
    for (const t of ['estimates', 'work_orders', 'invoices', 'purchase_invoices', 'customers']) {
      const f = resolveTableFeature(t);
      expect(f === null || STARTER.includes(f)).toBe(true);
    }
    for (const v of ['dashboard', 'estimates', 'workOrders', 'invoices', 'purchases', 'customers', 'materials', 'reports', 'settings']) {
      const f = resolveViewFeature(v);
      expect(f === null || STARTER.includes(f)).toBe(true);
    }
    expect(resolveViewFeature('hr')).toBe('attendance');
    expect(resolveViewFeature('pos')).toBe('pos');
  });

  it('treats full HR as including attendance', () => {
    expect(applyFeatureOverrides(['core', 'hr'], null)).toContain('attendance');
    expect(applyFeatureOverrides(['core', 'attendance'], null)).not.toContain('hr');
    expect(applyFeatureOverrides(['core', 'hr'], { remove: ['hr'] })).not.toContain('attendance');
  });

  it('applies add/remove overrides on top of plan features and never removes core', () => {
    const effective = applyFeatureOverrides(STARTER, { add: ['hr', 'shipping'], remove: ['invoices', 'core'] });
    expect(effective).toContain('hr');
    expect(effective).toContain('shipping');
    expect(effective).not.toContain('invoices');
    expect(effective).toContain('core');
    expect(applyFeatureOverrides(STARTER, null)).toEqual(STARTER);
    expect(applyFeatureOverrides(STARTER, '{bad')).toEqual(STARTER);
  });

  it('normalizes stored overrides: drops unknown keys, dedupes, and add wins over remove', () => {
    expect(normalizeFeatureOverrides({ add: ['hr', 'hr', 'bogus', 3], remove: ['hr', 'shipping'] })).toEqual({
      add: ['hr'],
      remove: ['shipping'],
    });
    expect(normalizeFeatureOverrides(undefined)).toEqual({ add: [], remove: [] });
  });

  it('labels every feature and explains a locked module without naming a plan', () => {
    for (const k of FEATURE_KEYS) expect(FEATURE_LABELS_AR[k]).toBeTruthy();
    expect(SELLABLE_FEATURES).not.toContain('core');
    expect(featureLockedMessageAr('hr')).toContain(FEATURE_LABELS_AR.hr);
    expect(featureLockedMessageAr('hr')).not.toMatch(/Pro|الاحترافية/);
    expect(featureLockedMessageAr('invoices')).toContain('غير مفعّلة');
  });
});
