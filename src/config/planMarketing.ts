/** What a plan card may promise. Shared by the public pricing section and the in-app subscription page. */
import { FEATURE_LABELS_AR, isFeatureKey } from './featureMap';
import { arCount, type ArNoun } from '../utils/arabicCount';

export interface MarketedPlan {
  features: string[];
  maxUsers: number | null;
  maxEmployees: number | null;
  maxDevices: number | null;
}

/** Plan that new companies try for free; set by the registration function in the database (migration 026). */
export const TRIAL_PLAN_CODE = 'pro';

/** Included in every plan, so listing them says nothing about the difference between plans. */
const ALWAYS_INCLUDED = new Set(['core', 'customers', 'suppliers']);

/**
 * Plan keys that do not unlock anything of their own yet (the executive report tab is part of
 * `reports`), so they must not be advertised as a benefit of the higher plan.
 */
const NOT_A_BENEFIT = new Set(['executive_reports']);

const USERS: ArNoun = { one: 'مستخدم واحد', two: 'مستخدمان', few: 'مستخدمين', many: 'مستخدماً', hundred: 'مستخدم' };
const EMPLOYEES: ArNoun = { one: 'موظف واحد', two: 'موظفان', few: 'موظفين', many: 'موظفاً', hundred: 'موظف' };
const DEVICES: ArNoun = {
  one: 'جهاز بصمة واحد',
  two: 'جهازا بصمة',
  few: 'أجهزة بصمة',
  many: 'جهازاً للبصمة',
  hundred: 'جهاز بصمة',
};

/** Employee quotas only mean something when the HR module is part of the plan. */
export const planHasEmployees = (plan: Pick<MarketedPlan, 'features'>): boolean => plan.features.includes('hr');

/** Device quotas only mean something when fingerprint linking is part of the plan. */
export const planHasDevices = (plan: Pick<MarketedPlan, 'features'>): boolean => plan.features.includes('zkteco');

/** Quota lines (users, employees, devices), leaving out quotas of modules the plan does not include. */
export function planQuotaLines(plan: MarketedPlan): string[] {
  const lines = [plan.maxUsers === null ? 'عدد غير محدود من المستخدمين' : `حتى ${arCount(plan.maxUsers, USERS)}`];
  if (planHasEmployees(plan) && plan.maxEmployees !== null) {
    lines.push(`حتى ${arCount(plan.maxEmployees, EMPLOYEES)} في الموارد البشرية`);
  }
  if (planHasDevices(plan) && plan.maxDevices !== null && plan.maxDevices > 0) {
    lines.push(arCount(plan.maxDevices, DEVICES));
  }
  return lines;
}

/** Arabic labels of the modules that set this plan apart. */
export function planFeatureLines(plan: Pick<MarketedPlan, 'features'>): string[] {
  return plan.features
    .filter(isFeatureKey)
    .filter((f) => !ALWAYS_INCLUDED.has(f) && !NOT_A_BENEFIT.has(f))
    .map((f) => FEATURE_LABELS_AR[f]);
}
