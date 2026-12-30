/** Rules of the super admin plan editor, shared by the API server and the web client. */
import { FEATURE_LABELS_AR, isFeatureKey, MARKETING_ONLY_FEATURES, SELLABLE_FEATURES, type FeatureKey } from './featureMap';

/** Plan codes: short, lowercase, fixed once created (receipts, vouchers and subscriptions refer to them). */
export const PLAN_CODE_PATTERN = /^[a-z][a-z0-9_-]{1,31}$/;

/** Discount codes are typed by customers: uppercase letters, digits, - or _. */
export const DISCOUNT_CODE_PATTERN = /^[A-Z0-9][A-Z0-9_-]{2,31}$/;

/** Modules the editor can switch on or off; everything else in a plan's list is left untouched. */
export const EDITABLE_PLAN_FEATURES: FeatureKey[] = [...SELLABLE_FEATURES, 'contracting_work_orders', ...MARKETING_ONLY_FEATURES];

export interface PlanLimits {
  maxUsers: number | null;
  maxEmployees: number | null;
  maxDevices: number | null;
  maxStorageMb: number | null;
  features: string[];
}

/** Subscribers of a plan and the highest consumption any one of them has reached. */
export interface PlanUsage {
  tenantsCount: number;
  pendingReceiptsCount: number;
  peakUsers: number;
  peakEmployees: number;
  peakDevices: number;
  peakStorageMb: number;
}

/** Applies the editor's selection, keeping keys it does not manage (such as `core`). */
export function mergePlanFeatures(current: readonly string[], selected: readonly string[]): string[] {
  const kept = current.filter((f) => !(EDITABLE_PLAN_FEATURES as string[]).includes(f));
  return [...kept, ...EDITABLE_PLAN_FEATURES.filter((f) => selected.includes(f))];
}

/** Fingerprint devices feed attendance, so they are useless without attendance or full HR. */
export const isDeviceModuleOrphaned = (features: readonly string[]): boolean =>
  features.includes('zkteco') && !features.includes('hr') && !features.includes('attendance');

/** What current subscribers would notice, in Arabic; empty when the change only adds or nobody is subscribed. */
export function planChangeWarnings(before: PlanLimits, after: PlanLimits, usage: PlanUsage): string[] {
  if (usage.tenantsCount === 0) return [];
  const warnings: string[] = [];
  const removed = before.features.filter((f) => !after.features.includes(f)).filter(isFeatureKey);
  if (removed.length > 0) {
    warnings.push(`ستُقفل لدى المشتركين: ${removed.map((f) => FEATURE_LABELS_AR[f]).join('، ')}.`);
  }
  const limits: Array<[string, number | null, number]> = [
    ['المستخدمين', after.maxUsers, usage.peakUsers],
    ['الموظفين', after.maxEmployees, usage.peakEmployees],
    ['أجهزة البصمة', after.maxDevices, usage.peakDevices],
    ['التخزين بالميجابايت', after.maxStorageMb, usage.peakStorageMb],
  ];
  for (const [label, max, peak] of limits) {
    if (max !== null && peak > max) {
      warnings.push(`حد ${label} الجديد (${max}) أقل من استهلاك أحد المشتركين (${peak})، فلن يستطيع الإضافة.`);
    }
  }
  if (after.maxUsers !== null && usage.peakUsers > after.maxUsers) {
    warnings.push('لن يُقبل تجديد من تجاوز حد المستخدمين حتى يعطّل الزائد منهم.');
  }
  return warnings;
}
