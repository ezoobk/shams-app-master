/** What the page of a plan-locked module says: what it does, and the cheapest plan that opens it. */
import { BILLING_CYCLE_LABELS_AR, type BillingCycle } from './billingCycles';
import { ACTIVITY_FEATURES, withImpliedFeatures, type FeatureKey } from './featureMap';
import { planBillingCycles, type PlanOffer } from './planPricing';

export interface ModulePitch {
  /** Page name, when it is not the module's own name. */
  title?: string;
  text: string;
  points: string[];
}

/** One for each module that has a page of its own (VIEW_FEATURES). */
export const MODULE_PITCH_AR: Partial<Record<FeatureKey, ModulePitch>> = {
  estimates: {
    text: 'احسب تكلفة المنتج وسعر بيعه قبل أن تعطي العميل عرضاً.',
    points: ['حاسبة تكلفة بالمواد والعمالة ونسبة الربح', 'تقديرات محفوظة تنسخها وتعدّلها لعميل آخر', 'تحويل التقدير إلى أمر تصنيع'],
  },
  work_orders: {
    text: 'تابع كل عمل من بدايته حتى فاتورته النهائية.',
    points: ['أمر عمل مفتوح تضيف إليه المواد والعمالة أثناء التنفيذ', 'نسبة الزيادة والمكسب، والدفعات، والباقي على العميل', 'فاتورة نهائية من الأمر عند انتهائه'],
  },
  invoices: {
    text: 'أصدر فواتيرك وتابع ما لك عند العملاء.',
    points: ['فواتير مبدئية ونهائية', 'طباعة وتصدير PDF باسم شركتك وشعارها', 'كشف حساب لكل عميل'],
  },
  pos: {
    text: 'بع من شاشة واحدة سريعة للزبائن المباشرين.',
    points: ['أصناف جاهزة تضيفها بضغطة', 'إيصال حراري 80mm', 'ملخص مبيعات اليوم'],
  },
  purchases: {
    text: 'سجّل ما تشتريه واعرف ما عليك للموردين.',
    points: ['فواتير المشتريات', 'دليل الموردين وأرصدتهم', 'كشف حساب لكل مورد'],
  },
  public_requests: {
    text: 'انشر ما تحتاج شراءه في الموقع، فيتواصل معك الموردون أو يرسلون عروضهم.',
    points: ['طلبات شراء تظهر للموردين', 'العروض تصلك داخل النظام'],
  },
  inventory: {
    text: 'اعرف ما عندك من المواد وكم كلّفك، دون عدّ كل يوم.',
    points: ['رصيد كل مادة ومتوسط تكلفتها', 'يزيد بالشراء وينقص بالبيع والتصنيع من نفسه', 'تنبيه بالنواقص، وجرد وتسوية بسبب مكتوب'],
  },
  attendance: {
    title: 'الموارد البشرية',
    text: 'تابع موظفيك وحضورهم وانصرافهم.',
    points: ['سجل حضور يومي والتأخير والغياب', 'دليل الموظفين وجداول العمل والإجازات'],
  },
  reports: {
    text: 'اقرأ أرقام عملك في مكان واحد.',
    points: ['تقارير المبيعات والمشتريات', 'تصدير إلى Excel'],
  },
};

type OfferedPlan = PlanOffer & { code: string; nameAr: string; currency: string; features: string[] };

export interface UpgradeOffer {
  planCode: string;
  planNameAr: string;
  price: number;
  cycleLabelAr: string;
  currency: string;
}

const CYCLE_PRICE: Record<BillingCycle, (plan: PlanOffer) => number | undefined> = {
  monthly: (p) => p.priceMonthly,
  quarterly: (p) => p.priceQuarterly,
  semiannual: (p) => p.priceSemiannual,
  yearly: (p) => p.priceYearly,
};

/** The cheapest plan on sale that includes the module, at the shortest cycle it is sold for. */
export function cheapestPlanWith(feature: string, plans: readonly OfferedPlan[]): UpgradeOffer | null {
  const offers = plans
    .filter((p) => withImpliedFeatures(p.features).includes(feature))
    .map((p) => {
      const cycle = planBillingCycles(p)[0];
      return {
        planCode: p.code,
        planNameAr: p.nameAr,
        price: Number(CYCLE_PRICE[cycle](p)),
        cycleLabelAr: BILLING_CYCLE_LABELS_AR[cycle],
        currency: p.currency,
        yearly: Number(p.priceYearly),
      };
    })
    .sort((a, b) => a.yearly - b.yearly);
  if (offers.length === 0) return null;
  const { yearly: _yearly, ...best } = offers[0];
  return best;
}

/** True when the company's own plan opens this module for another activity (contracting). */
export const isOpenForAnotherActivity = (feature: string, ownFeatures: readonly string[]): boolean =>
  Object.entries(ACTIVITY_FEATURES).some(([key, rule]) => rule.opens === feature && ownFeatures.includes(key));
