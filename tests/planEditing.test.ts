import { describe, expect, it } from 'vitest';
import { isDeviceModuleOrphaned, mergePlanFeatures, planChangeWarnings, type PlanLimits } from '../src/config/planEditing';

const plan: PlanLimits = { maxUsers: 10, maxEmployees: 100, maxDevices: 3, maxStorageMb: 1024, features: ['core', 'hr', 'zkteco'] };
const usage = { tenantsCount: 2, pendingReceiptsCount: 0, peakUsers: 6, peakEmployees: 40, peakDevices: 1, peakStorageMb: 10 };

describe('plan editor rules', () => {
  it('keeps keys the editor does not manage', () => {
    expect(mergePlanFeatures(['core', 'customers', 'invoices', 'executive_reports'], ['hr'])).toEqual([
      'core', 'customers', 'hr',
    ]);
  });
  it('needs attendance or HR for fingerprint devices', () => {
    expect(isDeviceModuleOrphaned(['zkteco'])).toBe(true);
    expect(isDeviceModuleOrphaned(['zkteco', 'hr'])).toBe(false);
    expect(isDeviceModuleOrphaned(['zkteco', 'attendance'])).toBe(false);
  });
  it('is silent when nothing is taken away or nobody is subscribed', () => {
    expect(planChangeWarnings(plan, { ...plan, maxUsers: null }, usage)).toEqual([]);
    expect(planChangeWarnings(plan, { ...plan, maxUsers: 1, features: [] }, { ...usage, tenantsCount: 0 })).toEqual([]);
  });
  it('warns about removed modules and limits below current consumption', () => {
    const warnings = planChangeWarnings(plan, { ...plan, maxUsers: 5, features: ['core', 'hr'] }, usage).join(' ');
    expect(warnings).toContain('ربط أجهزة البصمة');
    expect(warnings).toContain('(5)');
    expect(warnings).toContain('تجديد');
    expect(warnings).not.toContain('الموظفين');
  });
});
