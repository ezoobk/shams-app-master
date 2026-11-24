import { API_BASE_URL, getAuthToken, type ApiResult } from './client';
import type {
  HRDayAttendanceAnalysis,
  HRMonthAttendanceAnalysis,
  HRPayrollItem,
  HRDetectedOvertimePeriod,
  HREndOfServiceSettlement,
} from '../types';

async function postService<TResponse>(
  path: string,
  payload: unknown,
  signal?: AbortSignal
): Promise<ApiResult<TResponse>> {
  if (signal?.aborted) {
    return { success: false, error: '' };
  }

  let callerAborted = false;
  const controller = new AbortController();
  const onAbort = () => {
    callerAborted = true;
    controller.abort();
  };
  if (signal) {
    signal.addEventListener('abort', onAbort, { once: true });
  }
  const timeout = setTimeout(() => controller.abort(), 30000);

  try {
    const headers: Record<string, string> = { 'Content-Type': 'application/json' };
    const token = getAuthToken();
    if (token) {
      headers.Authorization = `Bearer ${token}`;
    }

    const res = await fetch(`${API_BASE_URL}${path}`, {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    clearTimeout(timeout);
    if (signal) signal.removeEventListener('abort', onAbort);

    if (!res.ok) {
      if (res.status === 401 && token && typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('shams-unauthorized'));
      }
      const text = await res.text();
      let errorMsg = `HTTP ${res.status}`;
      try {
        const parsed = JSON.parse(text) as { error?: string };
        if (parsed.error) errorMsg = parsed.error;
      } catch {}
      return { success: false, error: errorMsg, status: res.status };
    }

    return (await res.json()) as ApiResult<TResponse>;
  } catch (err: unknown) {
    clearTimeout(timeout);
    if (signal) signal.removeEventListener('abort', onAbort);
    const isAbort = err instanceof DOMException ? err.name === 'AbortError' : false;
    if (isAbort && (callerAborted || signal?.aborted)) {
      return { success: false, error: '' };
    }
    const msg = err instanceof Error ? err.message : 'خطأ في الاتصال بالخادم';
    return { success: false, error: msg };
  }
}

// ─── Attendance Server APIs ──────────────────────────────────────────────────

export interface AnalyzeDayParams {
  date: string;
  employeeId?: string;
  employeeIds?: string[];
  includeInactive?: boolean;
}

export function apiAnalyzeDayAttendance(
  params: AnalyzeDayParams & { employeeId: string },
  signal?: AbortSignal
): Promise<ApiResult<HRDayAttendanceAnalysis>>;
export function apiAnalyzeDayAttendance(
  params: Omit<AnalyzeDayParams, 'employeeId'>,
  signal?: AbortSignal
): Promise<ApiResult<HRDayAttendanceAnalysis[]>>;
export function apiAnalyzeDayAttendance(
  params: AnalyzeDayParams,
  signal?: AbortSignal
): Promise<ApiResult<HRDayAttendanceAnalysis | HRDayAttendanceAnalysis[]>> {
  return postService<HRDayAttendanceAnalysis | HRDayAttendanceAnalysis[]>(
    '/api/attendance/analyze-day',
    params,
    signal
  );
}

export interface AnalyzeMonthParams {
  yearMonth: string;
  employeeId?: string;
  employeeIds?: string[];
  includeInactive?: boolean;
  periodStart?: string;
  periodEnd?: string;
  startDate?: string;
  endDate?: string;
}

export function apiAnalyzeMonthAttendance(
  params: AnalyzeMonthParams & { employeeId: string },
  signal?: AbortSignal
): Promise<ApiResult<HRMonthAttendanceAnalysis>>;
export function apiAnalyzeMonthAttendance(
  params: Omit<AnalyzeMonthParams, 'employeeId'>,
  signal?: AbortSignal
): Promise<ApiResult<Record<string, HRMonthAttendanceAnalysis>>>;
export function apiAnalyzeMonthAttendance(
  params: AnalyzeMonthParams,
  signal?: AbortSignal
): Promise<ApiResult<HRMonthAttendanceAnalysis | Record<string, HRMonthAttendanceAnalysis>>> {
  return postService<HRMonthAttendanceAnalysis | Record<string, HRMonthAttendanceAnalysis>>(
    '/api/attendance/analyze-month',
    params,
    signal
  );
}

export function apiDetectDayOvertimePeriods(
  date: string,
  signal?: AbortSignal
): Promise<ApiResult<HRDetectedOvertimePeriod[]>> {
  return postService<HRDetectedOvertimePeriod[]>(
    '/api/attendance/detect-overtime',
    { date },
    signal
  );
}

// ─── Payroll & Settlement Server APIs ────────────────────────────────────────

export interface CalculatePeriodPayrollParams {
  yearMonth: string;
  periodStart?: string;
  periodEnd?: string;
}

export function apiCalculatePeriodPayroll(
  { yearMonth, periodStart, periodEnd }: CalculatePeriodPayrollParams,
  signal?: AbortSignal
): Promise<ApiResult<HRPayrollItem[]>> {
  return postService<HRPayrollItem[]>(
    '/api/payroll/calculate-period',
    {
      yearMonth,
      periodStart,
      periodEnd,
      customStartDate: periodStart,
      customEndDate: periodEnd,
    },
    signal
  );
}

export interface CalculateEmployeePayrollParams {
  employeeId: string;
  yearMonth: string;
  periodStart?: string;
  periodEnd?: string;
}

export function apiCalculateEmployeePayroll(
  { employeeId, yearMonth, periodStart, periodEnd }: CalculateEmployeePayrollParams,
  signal?: AbortSignal
): Promise<ApiResult<HRPayrollItem>> {
  return postService<HRPayrollItem>(
    '/api/payroll/calculate-employee',
    {
      employeeId,
      yearMonth,
      periodStart,
      periodEnd,
      customStartDate: periodStart,
      customEndDate: periodEnd,
    },
    signal
  );
}

export interface CalculateSettlementRequest {
  employeeId: string;
  terminationDate: string;
  month: string;
  startDate?: string;
  endDate?: string;
  leaveBalanceDays?: number;
  leaveBalancePayout?: number;
  endOfServiceGratuity?: number;
  otherDeductions?: number;
  notes?: string;
}

export type ServerSettlementResult = Omit<HREndOfServiceSettlement, 'id' | 'isSettled'> & {
  monthAttendance: HRMonthAttendanceAnalysis;
};

export function apiCalculateSettlement(
  params: CalculateSettlementRequest,
  signal?: AbortSignal
): Promise<ApiResult<ServerSettlementResult>> {
  return postService<ServerSettlementResult>('/api/payroll/calculate-settlement', params, signal);
}

// ─── Invoices & Estimates Server APIs ────────────────────────────────────────

export interface InvoiceCalcItemPayload {
  sellPrice: number;
  requestedQty: number;
  desc?: string;
  serialNumber?: string;
}

export interface InvoiceCalcRequest {
  items: InvoiceCalcItemPayload[];
  discountType?: 'percent' | 'fixed';
  discountValue?: number;
}

export interface InvoiceCalcResponse {
  subtotal: number;
  discount: number;
  netTotal: number;
  tafqeet: string;
}

export function apiCalculateInvoice(
  params: InvoiceCalcRequest,
  signal?: AbortSignal
): Promise<ApiResult<InvoiceCalcResponse>> {
  return postService<InvoiceCalcResponse>('/api/invoices/calculate', params, signal);
}

export interface EstimateMaterialPayload {
  price: number;
  qty: number;
  itemName?: string;
  name?: string;
  unit?: string;
  worksOf?: string;
}

export interface EstimateCalcRequest {
  materials: EstimateMaterialPayload[];
  profitPercentage?: number;
  sellPrice?: number;
}

export interface EstimateCalcResponse {
  totalCost: number;
  profit: number;
  profitPercentage: number;
  sellPrice: number;
}

export function apiCalculateEstimatePricing(
  params: EstimateCalcRequest,
  signal?: AbortSignal
): Promise<ApiResult<EstimateCalcResponse>> {
  return postService<EstimateCalcResponse>('/api/estimates/calculate', params, signal);
}
