import { API_BASE_URL, getAuthToken, type ApiResult } from './client';
import { downloadStorageAsset } from './storageApi';

export type ReportJobCategory =
  | 'financial_summary'
  | 'sales_invoices'
  | 'purchase_invoices'
  | 'hr_payroll_monthly';

export type ReportExportFormat = 'csv' | 'json';

export type BackgroundJobStatus = 'queued' | 'processing' | 'completed' | 'failed';

export interface BackgroundJobParams {
  category: ReportJobCategory;
  format: ReportExportFormat;
  startDate?: string;
  endDate?: string;
}

export interface BackgroundJobItem {
  id: string;
  tenantId: string;
  requestedByUserId: string;
  jobType: string;
  status: BackgroundJobStatus;
  progress: number;
  params: BackgroundJobParams;
  resultStorageKey: string | null;
  resultFilename: string | null;
  resultMimeType: string | null;
  errorMessage: string | null;
  attempts: number;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
  downloadUrl?: string;
  expiresInSeconds?: number;
}

function buildAuthHeaders(includeJsonContentType = false): Headers {
  const headers = new Headers();
  const token = getAuthToken();
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  if (includeJsonContentType) {
    headers.set('Content-Type', 'application/json');
  }
  return headers;
}

export async function enqueueReportExportJob(payload: {
  category: ReportJobCategory;
  format: ReportExportFormat;
  startDate?: string;
  endDate?: string;
}): Promise<ApiResult<BackgroundJobItem>> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/jobs/reports`, {
      method: 'POST',
      headers: buildAuthHeaders(true),
      body: JSON.stringify(payload),
    });
    const json = (await res.json().catch(() => ({}))) as ApiResult<BackgroundJobItem>;
    if (!res.ok || !json.success || !json.data) {
      return {
        success: false,
        status: res.status,
        code: json.code,
        error: json.error || `تعذر إرسال طلب التصدير (${res.status})`,
      };
    }
    return { success: true, status: res.status, data: json.data };
  } catch {
    return { success: false, error: 'تعذر الاتصال بالخادم لإرسال مهمة التصدير.' };
  }
}

export async function listBackgroundJobs(): Promise<ApiResult<BackgroundJobItem[]>> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/jobs`, {
      method: 'GET',
      headers: buildAuthHeaders(false),
    });
    const json = (await res.json().catch(() => ({}))) as ApiResult<BackgroundJobItem[]>;
    if (!res.ok || !json.success || !Array.isArray(json.data)) {
      return {
        success: false,
        status: res.status,
        code: json.code,
        error: json.error || `تعذر جلب سجل مهام التصدير (${res.status})`,
      };
    }
    return { success: true, status: res.status, data: json.data };
  } catch {
    return { success: false, error: 'تعذر الاتصال بالخادم لجلب المهام الخلفية.' };
  }
}

export async function getBackgroundJobById(jobId: string): Promise<ApiResult<BackgroundJobItem>> {
  try {
    const res = await fetch(`${API_BASE_URL}/api/jobs/${encodeURIComponent(jobId)}`, {
      method: 'GET',
      headers: buildAuthHeaders(false),
    });
    const json = (await res.json().catch(() => ({}))) as ApiResult<BackgroundJobItem>;
    if (!res.ok || !json.success || !json.data) {
      return {
        success: false,
        status: res.status,
        code: json.code,
        error: json.error || `تعذر الاستعلام عن حالة المهمة (${res.status})`,
      };
    }
    return { success: true, status: res.status, data: json.data };
  } catch {
    return { success: false, error: 'تعذر الاتصال بالخادم لتحديث حالة المهمة.' };
  }
}

export async function downloadBackgroundJobFile(job: BackgroundJobItem): Promise<void> {
  if (!job.downloadUrl) {
    throw new Error('رابط التنزيل المؤقت غير جاهز بعد.');
  }
  const fallbackExt = job.params?.format === 'json' ? 'json' : 'csv';
  const filename = job.resultFilename || `shams-report-${job.id.slice(0, 8)}.${fallbackExt}`;
  await downloadStorageAsset(job.downloadUrl, filename);
}
