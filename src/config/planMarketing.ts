/** What a plan card may promise. Shared by the public pricing section and the in-app subscription page. */
import { FEATURE_LABELS_AR, isFeatureKey } from './featureMap';
import { arCount, type ArNoun } from '../utils/arabicCount';

export interface MarketedPlan {
  features: string[];
  maxUsers: number | null;
  maxEmployees: number | null;
  maxDevices: number | null;
}

/** Plan that new companies try for free; set by the registration function in the database (migration 043). */
export const TRIAL_PLAN_CODE = 'enterprise';

/** Included in every plan, so listing them says nothing about the difference between plans. */
const ALWAYS_INCLUDED = new Set(['core', 'customers', 'suppliers']);

/** Implied by a module listed next to it (full HR covers attendance), so not worth a line of its own. */
const IMPLIED_BY: Record<string, string> = { attendance: 'hr' };

const USERS: ArNoun = { one: 'مستخدم واحد', two: 'مستخدمان', few: 'مستخدمين', many: 'مستخدماً', hundred: 'مستخدم' };
const EMPLOYEES: ArNoun = { one: 'موظف واحد', two: 'موظفان', few: 'موظفين', many: 'موظفاً', hundred: 'موظف' };
const DEVICES: ArNoun = {
  one: 'جهاز بصمة واحد',
  two: 'جهازا بصمة',
  few: 'أجهزة بصمة',
  many: 'جهازاً للبصمة',
  hundred: 'جهاز بصمة',
};

/** Employee quotas only mean something when attendance or full HR is part of the plan. */
export const planHasEmployees = (plan: Pick<MarketedPlan, 'features'>): boolean =>
  plan.features.includes('hr') || plan.features.includes('attendance');

/** Device quotas only mean something when fingerprint linking is part of the plan. */
export const planHasDevices = (plan: Pick<MarketedPlan, 'features'>): boolean => plan.features.includes('zkteco');

/** Quota lines (users, employees, devices), leaving out quotas of modules the plan does not include. */
export function planQuotaLines(plan: MarketedPlan): string[] {
  const lines = [plan.maxUsers === null ? 'عدد غير محدود من المستخدمين' : `حتى ${arCount(plan.maxUsers, USERS)}`];
  if (planHasEmployees(plan) && plan.maxEmployees !== null) {
    // Attendance-only plans track employees too, without payroll.
    const where = plan.features.includes('hr') ? 'في الموارد البشرية' : 'في الحضور والانصراف';
    lines.push(`حتى ${arCount(plan.maxEmployees, EMPLOYEES)} ${where}`);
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
    .filter((f) => !ALWAYS_INCLUDED.has(f) && !(IMPLIED_BY[f] && plan.features.includes(IMPLIED_BY[f])))
    .map((f) => FEATURE_LABELS_AR[f]);
}
