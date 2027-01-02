import { txQuery } from '../../db/tenantContext';
import { QuotaGuardError } from '../../middleware/quotaGuard';
import type { ReportJobParams } from './jobQueueTypes';
import { fetchTenantSubscriptionStatusInTx } from '../subscriptionService';

export interface ReportArtifact {
  headers: string[];
  csvRows: Array<Array<string | number | boolean | null | undefined>>;
  jsonRows: Array<Record<string, unknown>>;
  filenamePrefix: string;
}

function roundAmount(value: number): number {
  return Number.isFinite(value) ? Number(value.toFixed(3)) : 0;
}

async function generateFinancialSummaryArtifact(params: ReportJobParams): Promise<ReportArtifact> {
  const startDate = params.startDate ?? null;
  const endDate = params.endDate ?? null;

  const salesRes = await txQuery<{ month_key: string; inv_count: string; total_sales: string }>(
    `SELECT COALESCE(TO_CHAR(date, 'YYYY-MM'), 'غير محدد') AS month_key,
            COUNT(*)::text AS inv_count, COALESCE(SUM(net_total), 0)::text AS total_sales
     FROM public.invoices
     WHERE type IS DISTINCT FROM 'preliminary'
       AND ($1::date IS NULL OR date >= $1::date) AND ($2::date IS NULL OR date <= $2::date)
     GROUP BY 1`,
    [startDate, endDate]
  );
  const purchasesRes = await txQuery<{ month_key: string; pur_count: string; total_purchases: string }>(
    `SELECT COALESCE(TO_CHAR(date, 'YYYY-MM'), 'غير محدد') AS month_key,
            COUNT(*)::text AS pur_count, COALESCE(SUM(net_total), 0)::text AS total_purchases
     FROM public.purchase_invoices
     WHERE status IS DISTINCT FROM 'draft'
       AND ($1::date IS NULL OR date >= $1::date) AND ($2::date IS NULL OR date <= $2::date)
     GROUP BY 1`,
    [startDate, endDate]
  );
  const payrollRes = await txQuery<{ month_key: string; total_payroll: string }>(
    `SELECT COALESCE(NULLIF(month, ''), TO_CHAR(payout_date, 'YYYY-MM'), 'غير محدد') AS month_key,
            COALESCE(SUM(total_net), 0)::text AS total_payroll
     FROM public.hr_payroll_records
     WHERE ($1::date IS NULL OR COALESCE(payout_date, end_date, start_date) >= $1::date)
       AND ($2::date IS NULL OR COALESCE(payout_date, start_date, end_date) <= $2::date)
     GROUP BY 1`,
    [startDate, endDate]
  );
  const settlementsRes = await txQuery<{ month_key: string; total_settlements: string }>(
    `SELECT COALESCE(NULLIF(month, ''), TO_CHAR(settlement_date, 'YYYY-MM'), 'غير محدد') AS month_key,
            COALESCE(SUM(net_payable), 0)::text AS total_settlements
     FROM public.hr_settlements
     WHERE is_settled = TRUE
       AND ($1::date IS NULL OR settlement_date >= $1::date)
       AND ($2::date IS NULL OR settlement_date <= $2::date)
     GROUP BY 1`,
    [startDate, endDate]
  );

  const monthMap = new Map<
    string,
    { month: string; salesCount: number; salesTotal: number; purchasesCount: number; purchasesTotal: number; payrollTotal: number; settlementsTotal: number }
  >();
  const ensureMonth = (m: string) => {
    let entry = monthMap.get(m);
    if (!entry) {
      entry = { month: m, salesCount: 0, salesTotal: 0, purchasesCount: 0, purchasesTotal: 0, payrollTotal: 0, settlementsTotal: 0 };
      monthMap.set(m, entry);
    }
    return entry;
  };

  for (const r of salesRes.rows) {
    const e = ensureMonth(r.month_key);
    e.salesCount += Number.parseInt(r.inv_count, 10) || 0;
    e.salesTotal += Number.parseFloat(r.total_sales) || 0;
  }
  for (const r of purchasesRes.rows) {
    const e = ensureMonth(r.month_key);
    e.purchasesCount += Number.parseInt(r.pur_count, 10) || 0;
    e.purchasesTotal += Number.parseFloat(r.total_purchases) || 0;
  }
  for (const r of payrollRes.rows) ensureMonth(r.month_key).payrollTotal += Number.parseFloat(r.total_payroll) || 0;
  for (const r of settlementsRes.rows) ensureMonth(r.month_key).settlementsTotal += Number.parseFloat(r.total_settlements) || 0;

  const jsonRows = Array.from(monthMap.values())
    .sort((a, b) => b.month.localeCompare(a.month))
    .map((m) => {
      const hrTotal = roundAmount(m.payrollTotal + m.settlementsTotal);
      return {
        month: m.month,
        salesCount: m.salesCount,
        salesTotal: roundAmount(m.salesTotal),
        purchasesCount: m.purchasesCount,
        purchasesTotal: roundAmount(m.purchasesTotal),
        payrollAndSettlementsTotal: hrTotal,
        netOperatingCashFlow: roundAmount(m.salesTotal - (m.purchasesTotal + hrTotal)),
      };
    });

  return {
    filenamePrefix: 'financial-summary',
    headers: ['الشهر', 'عدد فواتير المبيعات', 'إجمالي المبيعات (د.ل)', 'عدد فواتير المشتريات', 'إجمالي المشتريات (د.ل)', 'الرواتب والتسويات (د.ل)', 'المبيعات بعد المصروفات (د.ل)'],
    csvRows: jsonRows.map((r) => [r.month, r.salesCount, r.salesTotal.toFixed(3), r.purchasesCount, r.purchasesTotal.toFixed(3), r.payrollAndSettlementsTotal.toFixed(3), r.netOperatingCashFlow.toFixed(3)]),
    jsonRows,
  };
}

async function generateSalesInvoicesArtifact(params: ReportJobParams): Promise<ReportArtifact> {
  const res = await txQuery<{ id: string; date_str: string | null; customer_name: string | null; type: string | null; total: string; discount: string; net_total: string }>(
    `SELECT id, date::text AS date_str, customer_name, type, total::text, discount::text, net_total::text
     FROM public.invoices
     WHERE ($1::date IS NULL OR date >= $1::date) AND ($2::date IS NULL OR date <= $2::date)
     ORDER BY date DESC NULLS LAST, id DESC`,
    [params.startDate ?? null, params.endDate ?? null]
  );
  const jsonRows = res.rows.map((r) => ({
    id: r.id,
    date: r.date_str ?? '',
    customerName: r.customer_name ?? '',
    type: r.type === 'preliminary' ? 'مبدئية' : 'نهائية',
    total: roundAmount(Number.parseFloat(r.total) || 0),
    discount: roundAmount(Number.parseFloat(r.discount) || 0),
    netTotal: roundAmount(Number.parseFloat(r.net_total) || 0),
  }));
  return {
    filenamePrefix: 'sales-invoices',
    headers: ['رقم الفاتورة', 'التاريخ', 'العميل', 'النوع', 'الإجمالي', 'الخصم', 'الصافي (د.ل)'],
    csvRows: jsonRows.map((r) => [r.id, r.date, r.customerName, r.type, r.total.toFixed(3), r.discount.toFixed(3), r.netTotal.toFixed(3)]),
    jsonRows,
  };
}

async function generatePurchaseInvoicesArtifact(params: ReportJobParams): Promise<ReportArtifact> {
  const res = await txQuery<{ id: string; date_str: string | null; supplier_name: string | null; invoice_number: string | null; status: string | null; total: string; discount: string; net_total: string }>(
    `SELECT id, date::text AS date_str, supplier_name, invoice_number, status, total::text, discount::text, net_total::text
     FROM public.purchase_invoices
     WHERE ($1::date IS NULL OR date >= $1::date) AND ($2::date IS NULL OR date <= $2::date)
     ORDER BY date DESC NULLS LAST, id DESC`,
    [params.startDate ?? null, params.endDate ?? null]
  );
  const jsonRows = res.rows.map((r) => ({
    id: r.id,
    invoiceNumber: r.invoice_number ?? '',
    date: r.date_str ?? '',
    supplierName: r.supplier_name ?? '',
    status: r.status ?? 'completed',
    total: roundAmount(Number.parseFloat(r.total) || 0),
    discount: roundAmount(Number.parseFloat(r.discount) || 0),
    netTotal: roundAmount(Number.parseFloat(r.net_total) || 0),
  }));
  return {
    filenamePrefix: 'purchase-invoices',
    headers: ['المعرف', 'رقم فاتورة المورد', 'التاريخ', 'المورد', 'الحالة', 'الإجمالي', 'الخصم', 'الصافي (د.ل)'],
    csvRows: jsonRows.map((r) => [r.id, r.invoiceNumber, r.date, r.supplierName, r.status, r.total.toFixed(3), r.discount.toFixed(3), r.netTotal.toFixed(3)]),
    jsonRows,
  };
}

async function generateHrPayrollArtifact(params: ReportJobParams): Promise<ReportArtifact> {
  const res = await txQuery<{
    id: string; month: string; total_base: string; total_overtime: string; total_bonuses: string;
    total_advances: string; total_delay_deductions: string; total_net: string; is_approved: boolean; payout_str: string | null; payment_method: string | null;
  }>(
    `SELECT id, month, total_base::text, total_overtime::text, total_bonuses::text,
            total_advances::text, total_delay_deductions::text, total_net::text,
            is_approved, payout_date::text AS payout_str, payment_method
     FROM public.hr_payroll_records
     WHERE ($1::date IS NULL OR COALESCE(payout_date, end_date, start_date) >= $1::date)
       AND ($2::date IS NULL OR COALESCE(payout_date, start_date, end_date) <= $2::date)
     ORDER BY month DESC, id DESC`,
    [params.startDate ?? null, params.endDate ?? null]
  );
  const jsonRows = res.rows.map((r) => ({
    id: r.id,
    month: r.month,
    totalBase: roundAmount(Number.parseFloat(r.total_base) || 0),
    totalOvertime: roundAmount(Number.parseFloat(r.total_overtime) || 0),
    totalBonuses: roundAmount(Number.parseFloat(r.total_bonuses) || 0),
    totalAdvances: roundAmount(Number.parseFloat(r.total_advances) || 0),
    totalDelayDeductions: roundAmount(Number.parseFloat(r.total_delay_deductions) || 0),
    totalNet: roundAmount(Number.parseFloat(r.total_net) || 0),
    approved: Boolean(r.is_approved),
    payoutDate: r.payout_str ?? '',
    paymentMethod: r.payment_method ?? '',
  }));
  return {
    filenamePrefix: 'hr-payroll-monthly',
    headers: ['معرف الكشف', 'الشهر', 'الأساسي', 'الإضافي', 'المكافآت', 'السلف', 'خصم التأخير', 'الصافي المستحق (د.ل)', 'معتمد', 'تاريخ الصرف', 'طريقة الصرف'],
    csvRows: jsonRows.map((r) => [
      r.id, r.month, r.totalBase.toFixed(3), r.totalOvertime.toFixed(3), r.totalBonuses.toFixed(3),
      r.totalAdvances.toFixed(3), r.totalDelayDeductions.toFixed(3), r.totalNet.toFixed(3),
      r.approved ? 'نعم' : 'لا', r.payoutDate, r.paymentMethod,
    ]),
    jsonRows,
  };
}

/** Module each export category belongs to; exports are refused when the tenant lacks it. */
const REPORT_CATEGORY_FEATURES: Record<string, { feature: string; message: string }> = {
  sales_invoices: { feature: 'invoices', message: 'باقتك الحالية لا تدعم تصدير تقارير الفواتير.' },
  purchase_invoices: { feature: 'purchases', message: 'باقتك الحالية لا تدعم تصدير تقارير المشتريات.' },
  hr_payroll_monthly: { feature: 'hr', message: 'باقتك الحالية لا تدعم تصدير تقارير الموارد البشرية والرواتب.' },
  financial_summary: { feature: 'reports', message: 'باقتك الحالية لا تدعم تصدير التقارير.' },
};

export async function buildReportArtifactInTx(
  tenantId: string,
  params: ReportJobParams
): Promise<ReportArtifact> {
  const gate = REPORT_CATEGORY_FEATURES[params.category] ?? REPORT_CATEGORY_FEATURES.financial_summary;
  const sub = await fetchTenantSubscriptionStatusInTx(tenantId);
  if (!sub || !sub.features.includes(gate.feature)) {
    throw new QuotaGuardError(403, 'FEATURE_NOT_IN_PLAN', gate.message);
  }
  switch (params.category) {
    case 'sales_invoices':
      return generateSalesInvoicesArtifact(params);
    case 'purchase_invoices':
      return generatePurchaseInvoicesArtifact(params);
    case 'hr_payroll_monthly':
      return generateHrPayrollArtifact(params);
    case 'financial_summary':
    default:
      return generateFinancialSummaryArtifact(params);
  }
}
