/**
 * src/api/client.ts
 *
 * عميل HTTP موحد ونقي لتطبيق الويب (Web SaaS Client).
 * - يعتمد حصرياً على بروتوكول HTTP القياسي عبر Fetch API.
 * - يقرأ عنوان الخادم من متغير البيئة VITE_API_URL للسحابة مع قيمة احتياطية للتطوير المحلي.
 * - يرفق توكن التوثيق JWT تلقائياً في ترويسة Authorization لجميع الطلبات المحمية.
 * - يدعم المزامنة اللحظية عبر Server-Sent Events (SSE).
 */

import type { User, AuditLogEntry, AttachmentItem, WorkOrder, HRSyncStats } from '../types';
import type { NavPreferences } from '../config/navPreferences';
import type { GuideState } from '../config/guideState';
import {
  extractApiErrorInfo,
  formatNetworkError,
  getPayloadTimeoutMs,
  inFlightHealthCheck,
  isSseEventsUrl,
} from './networkResilience';

function resolveApiBaseUrl(): string {
  // 1. الأولوية القصوى لمتغير البيئة في بيئة السحابة والإنتاج (SaaS Deployment)
  const envUrl = import.meta.env?.VITE_API_URL;
  if (envUrl && typeof envUrl === 'string' && envUrl.trim() !== '') {
    return envUrl.trim().replace(/\/+$/, '');
  }

  // 2. إذا تم التشغيل داخل المتصفح
  if (typeof window !== 'undefined' && window.location) {
    const { hostname, origin } = window.location;

    // وضع التطوير المحلي (Vite Dev Server)
    if (import.meta.env?.DEV) {
      return `http://${hostname}:3112`;
    }

    // إذا فُتح عبر نطاق ويب أو شبكة داخلية
    if (origin && origin !== 'null' && !origin.startsWith('file:')) {
      return origin;
    }
  }

  // 3. القيمة الافتراضية الاحتياطية
  return 'http://localhost:3112';
}

const API_BASE_URL = resolveApiBaseUrl();

let authToken: string | null = null;

export function setAuthToken(token: string | null) {
  authToken = token;
  if (typeof window !== 'undefined') {
    if (token) {
      try { localStorage.setItem('shams_auth_token', token); } catch {}
    } else {
      try { localStorage.removeItem('shams_auth_token'); } catch {}
    }
    window.dispatchEvent(new CustomEvent('shams-auth-changed', { detail: { token } }));
  }
}

export function getAuthToken(): string | null {
  if (!authToken && typeof window !== 'undefined') {
    try { authToken = localStorage.getItem('shams_auth_token'); } catch {}
  }
  return authToken;
}

export const isAuthenticated = (): boolean => !!getAuthToken();

// ─── Unified Response Type ─────────────────────────────────────────────────
export interface ApiResult<T = unknown> {
  success: boolean;
  data?: T;
  error?: string;
  code?: string;
  status?: number;
  aborted?: boolean;
  user?: User;
  token?: string;
  id?: string;
  filePath?: string;
  accessible?: boolean;
  backupFolder?: string;
  config?: BackupConfig;
  [key: string]: unknown;
}

// ─── In-flight GET Deduplication Map ───────────────────────────────────────
const inFlightGetRequests = new Map<string, Promise<ApiResult<unknown>>>();

// ─── Network Error Handler ──────────────────────────────────────────────────
async function safeFetch<T>(url: string, options?: RequestInit): Promise<ApiResult<T>> {
  const method = (options?.method || 'GET').toUpperCase();
  const isGet = method === 'GET';

  // If this is an in-flight GET request, reuse the existing promise to prevent duplicate concurrent network calls
  if (isGet && inFlightGetRequests.has(url)) {
    return inFlightGetRequests.get(url) as Promise<ApiResult<T>>;
  }

  // A retry runs the attempt again, not safeFetch: that would return this same promise and wait on itself forever.
  const attempt = async (retryCount: number): Promise<ApiResult<T>> => {
    const externalSignal = options?.signal;
    if (externalSignal?.aborted) {
      return { success: false, aborted: true, error: '' };
    }

    let callerAborted = false;
    const controller = new AbortController();
    const onExternalAbort = () => {
      callerAborted = true;
      controller.abort();
    };
    if (externalSignal) {
      externalSignal.addEventListener('abort', onExternalAbort, { once: true });
    }
    const timeoutMs = isSseEventsUrl(url) ? 0 : getPayloadTimeoutMs(options?.body, method);
    const timeout = timeoutMs > 0 ? setTimeout(() => controller.abort(), timeoutMs) : undefined;

    try {
      // Inject Authorization header if token exists
      const headers = new Headers(options?.headers || {});
      const token = getAuthToken();
      if (token && !headers.has('Authorization')) {
        headers.set('Authorization', `Bearer ${token}`);
      }

      const response = await fetch(url, { ...options, headers, signal: controller.signal });
      if (timeout !== undefined) clearTimeout(timeout);
      if (externalSignal) {
        externalSignal.removeEventListener('abort', onExternalAbort);
      }
      if (!response.ok) {
        // If 429 Too Many Requests on a safe GET, retry after backoff
        if (response.status === 429 && isGet && retryCount < 2) {
          const backoff = 600 * (retryCount + 1);
          console.warn(`[API] 429 rate limit on ${url}, retrying in ${backoff}ms (attempt ${retryCount + 1})...`);
          await new Promise((resolve) => setTimeout(resolve, backoff));
          return attempt(retryCount + 1);
        }

        const isAuthLoginRoute = url.includes('/api/auth/login');
        if (response.status === 401 && !isAuthLoginRoute && token && typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('shams-unauthorized'));
        }
        const text = await response.text();
        const { message: errorMsg, code: errorCode } = extractApiErrorInfo(response.status, text);
        const isExpectedFeatureOrAgent =
          (response.status === 501 && errorCode === 'AGENT_REQUIRED') ||
          (response.status === 403 && errorCode === 'FEATURE_NOT_IN_PLAN') ||
          (isGet && response.status === 403 && errorCode === 'PERMISSION_DENIED');
        if (!isExpectedFeatureOrAgent) {
          console.error(`[API] HTTP ${response.status} on ${url}:`, errorMsg);
        }
        return { success: false, error: errorMsg, code: errorCode, status: response.status };
      }
      return await response.json();
    } catch (err: unknown) {
      if (timeout !== undefined) clearTimeout(timeout);
      if (externalSignal) {
        externalSignal.removeEventListener('abort', onExternalAbort);
      }
      const errName = err instanceof Error ? err.name : '';
      if (errName === 'AbortError' && (callerAborted || externalSignal?.aborted)) {
        return { success: false, aborted: true, error: '' };
      }
      const formattedError = formatNetworkError(err);
      console.error(`[API] Network error on ${url}:`, formattedError);
      return { success: false, error: formattedError };
    }
  };
  const fetchPromise = attempt(0);

  if (isGet) {
    inFlightGetRequests.set(url, fetchPromise);
    fetchPromise.finally(() => {
      inFlightGetRequests.delete(url);
    });
  }

  return fetchPromise;
}

/** جلب بيانات الهوية البصرية العامة لشاشة تسجيل الدخول */
export async function getPublicBranding(
  tenantSlug?: string
): Promise<ApiResult<{ companyName?: string; logoUrl?: string; phone?: string; address?: string }>> {
  const cleanSlug = tenantSlug?.trim().toLowerCase();
  const query = cleanSlug ? `?tenantSlug=${encodeURIComponent(cleanSlug)}` : '';
  return safeFetch<{ companyName?: string; logoUrl?: string; phone?: string; address?: string }>(
    `${API_BASE_URL}/api/public/branding${query}`
  );
}

/** التحقق من صحة جلسة المستخدم الحالية من الخادم */
export async function getAuthMe(): Promise<
  ApiResult<{ user: User; tenantSlug?: string | null }>
> {
  const res = await safeFetch<{ user?: User; tenantSlug?: string | null }>(
    `${API_BASE_URL}/api/auth/me`
  );
  const rawUser = res.data?.user || res.user;
  if (res.success && rawUser) {
    const resolvedSlug =
      res.data?.tenantSlug ??
      (rawUser as User & { tenantSlug?: string | null }).tenantSlug ??
      null;
    const user: User = resolvedSlug ? { ...rawUser, tenantSlug: resolvedSlug } : rawUser;
    return { success: true, data: { user, tenantSlug: resolvedSlug } };
  }
  return { success: false, error: res.error || 'جلسة غير صالحة', status: res.status };
}

/** خيارات القائمة الجانبية الخاصة بالمستخدم الحالي (التبويبات التي أخفاها) */
export async function getNavPreferences(): Promise<ApiResult<NavPreferences>> {
  return safeFetch<NavPreferences>(`${API_BASE_URL}/api/auth/me/nav-preferences`);
}

export async function saveNavPreferences(prefs: NavPreferences): Promise<ApiResult<NavPreferences>> {
  return safeFetch<NavPreferences>(`${API_BASE_URL}/api/auth/me/nav-preferences`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(prefs),
  });
}

/** ما شاهده المستخدم الحالي من دليل الاستخدام */
export async function getGuideState(): Promise<ApiResult<GuideState>> {
  return safeFetch<GuideState>(`${API_BASE_URL}/api/auth/me/guide-state`);
}

export async function saveGuideState(state: GuideState): Promise<ApiResult<GuideState>> {
  return safeFetch<GuideState>(`${API_BASE_URL}/api/auth/me/guide-state`, {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(state),
  });
}

/** تسجيل الدخول واستلام رمز JWT */
export async function apiLogin(
  username: string,
  password: string,
  tenantSlug?: string
): Promise<
  ApiResult<{
    token?: string;
    user?: User;
    tenantSlug?: string | null;
    requiresTwoFactor?: boolean;
    challengeToken?: string;
  }>
> {
  const cleanSlug = tenantSlug?.trim().toLowerCase();
  const res = await safeFetch<{
    token?: string;
    user?: User;
    tenantSlug?: string | null;
    requiresTwoFactor?: boolean;
    challengeToken?: string;
  }>(`${API_BASE_URL}/api/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      username,
      password,
      ...(cleanSlug ? { tenantSlug: cleanSlug } : {}),
    }),
  });
  const requiresTwoFactor = Boolean(res.data?.requiresTwoFactor || res.requiresTwoFactor);
  const challengeToken =
    typeof res.data?.challengeToken === 'string'
      ? res.data.challengeToken
      : typeof res.challengeToken === 'string'
        ? String(res.challengeToken)
        : undefined;
  if (res.success && requiresTwoFactor && challengeToken) {
    return {
      success: true,
      requiresTwoFactor: true,
      challengeToken,
      data: { requiresTwoFactor: true, challengeToken },
    };
  }
  const token = res.data?.token || res.token;
  const rawUser = res.data?.user || res.user;
  if (res.success && token && rawUser) {
    const resolvedSlug =
      res.data?.tenantSlug ??
      (rawUser as User & { tenantSlug?: string | null }).tenantSlug ??
      null;
    const user: User = resolvedSlug ? { ...rawUser, tenantSlug: resolvedSlug } : rawUser;
    setAuthToken(token);
    return { success: true, data: { token, user, tenantSlug: resolvedSlug } };
  }
  return { success: false, error: res.error || 'اسم المستخدم أو كلمة المرور غير صحيحة' };
}

// ─── Public API ────────────────────────────────────────────────────────────

/** جلب كامل مجموعة (جدول) من قاعدة البيانات */
export async function getCollection<T>(table: string): Promise<ApiResult<T[]>> {
  return safeFetch<T[]>(`${API_BASE_URL}/api/collection/${table}`);
}

/** جلب سجل تدقيق مفرد بكامل بياناته وتفاصيل التراجع */
export async function getAuditLog(id: string): Promise<ApiResult<AuditLogEntry>> {
  return safeFetch<AuditLogEntry>(`${API_BASE_URL}/api/collection/audit_logs/${id}`);
}

/** جلب مرفقات تقدير عند الطلب بكامل صورها */
export async function getEstimateAttachments(id: string | number): Promise<ApiResult<AttachmentItem[]>> {
  return safeFetch<AttachmentItem[]>(`${API_BASE_URL}/api/estimates/${id}/attachments`);
}

/** جلب أمر تصنيع مفرد بكامل بنوده ومرفقاته */
export async function getWorkOrder(id: string): Promise<ApiResult<WorkOrder>> {
  return safeFetch<WorkOrder>(`${API_BASE_URL}/api/work_orders/${id}`);
}

/** حفظ/تحديث عناصر في مجموعة */
export async function bulkUpsert<T = unknown>(table: string, items: T[]): Promise<ApiResult> {
  if (!items || items.length === 0) return { success: true };
  return safeFetch(`${API_BASE_URL}/api/collection/${table}/upsert`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(items),
  });
}

/** حذف عناصر من مجموعة بمعرفاتها */
export async function bulkDelete(table: string, ids: (string | number)[]): Promise<ApiResult> {
  if (!ids || ids.length === 0) return { success: true };
  return safeFetch(`${API_BASE_URL}/api/collection/${table}/delete`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ids }),
  });
}

/** جلب كائن من جدول store بمفتاحه */
export async function getObject<T>(key: string): Promise<ApiResult<T>> {
  return safeFetch<T>(`${API_BASE_URL}/api/store/${encodeURIComponent(key)}`);
}

/** حفظ كائن في جدول store بمفتاحه */
export async function setObject<T = unknown>(key: string, value: T): Promise<ApiResult> {
  return safeFetch(`${API_BASE_URL}/api/store/${encodeURIComponent(key)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(value),
  });
}

/** جلب حالة الترحيل */
export async function getMigrationStatus(): Promise<boolean> {
  const res = await safeFetch<boolean>(`${API_BASE_URL}/api/migration-status`);
  return res.success ? (res.data ?? false) : false;
}

export interface ServerCapabilities {
  nativePdf: boolean;
  directZkSync: boolean;
}

let cachedServerCapabilities: ServerCapabilities | null = null;

export function getCachedServerCapabilities(): ServerCapabilities | null {
  return cachedServerCapabilities;
}

/** فحص الاتصال بالخادم وتحديث قدرات الخادم المتاحة */
export async function checkServerHealth(): Promise<boolean> {
  return inFlightHealthCheck(async () => {
    const res = await safeFetch<Record<string, unknown>>(`${API_BASE_URL}/api/health`);
    if (res.success) {
      const rawCaps = (res as { capabilities?: Partial<ServerCapabilities> }).capabilities;
      if (rawCaps && typeof rawCaps === 'object') {
        cachedServerCapabilities = {
          nativePdf: Boolean(rawCaps.nativePdf),
          directZkSync: Boolean(rawCaps.directZkSync),
        };
      } else {
        // Legacy Electron server omits `capabilities` and handles `/api/render-pdf` natively
        cachedServerCapabilities = { nativePdf: true, directZkSync: true };
      }
    }
    return res.success;
  });
}

/** إرجاع قدرات الخادم المخزنة أو جلبها مرة واحدة من /api/health */
export async function fetchServerCapabilities(): Promise<ServerCapabilities | null> {
  if (cachedServerCapabilities) return cachedServerCapabilities;
  await checkServerHealth();
  return cachedServerCapabilities;
}

/** طلب وتوليد الرقم التسلسلي القادم ذرياً من الخادم الرئيسي */
export async function requestNextId(
  type: string,
  customerName = '',
  extraText = '',
  yearOverride?: number
): Promise<ApiResult<string>> {
  const res = await safeFetch<{ id?: string; error?: string } | string>(`${API_BASE_URL}/api/generate-id`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type, customerName, extraText, yearOverride }),
  });

  const dataObj = typeof res.data === 'object' && res.data !== null ? res.data : undefined;
  const generatedId = res?.id || dataObj?.id || (typeof res?.data === 'string' ? res.data : undefined);
  if (res && res.success && generatedId) {
    return { success: true, data: generatedId };
  }
  return { success: false, error: res?.error || dataObj?.error || 'تعذر حجز الرقم الإشاري من الخادم الرئيسي' };
}

/** طلب تذكرة بث قصيرة العمر مرتبطة بالمستأجر لفتح قناة SSE بأمان */
export async function requestEventsTicket(): Promise<ApiResult<{ ticket: string; expiresInMs: number }>> {
  return safeFetch<{ ticket: string; expiresInMs: number }>(`${API_BASE_URL}/api/events/ticket`, {
    method: 'POST',
  });
}

/** الاشتراك في التحديثات اللحظية لقاعدة البيانات عبر SSE باستخدام تذكرة قصيرة العمر */
export function setupRealtimeSync(): () => void {
  let disposed = false;
  let currentSource: EventSource | null = null;
  let reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  let reconnectAttempt = 0;

  const closeCurrentSource = () => {
    if (currentSource) {
      currentSource.close();
      currentSource = null;
    }
  };

  const scheduleReconnect = () => {
    if (disposed || !isAuthenticated()) return;
    if (reconnectTimer) clearTimeout(reconnectTimer);
    const delay = Math.min(30000, 1500 * 2 ** Math.min(reconnectAttempt, 4));
    reconnectAttempt += 1;
    reconnectTimer = setTimeout(() => {
      reconnectTimer = null;
      void connectWithTicket();
    }, delay);
  };

  const connectWithTicket = async () => {
    if (disposed || !isAuthenticated()) return;
    const ticketRes = await requestEventsTicket();
    if (disposed || !isAuthenticated()) return;

    const ticket = ticketRes.data?.ticket;
    if (!ticketRes.success || !ticket) {
      if (ticketRes.status === 401) {
        return;
      }
      const alive = await checkServerHealth();
      if (!alive && !disposed && isAuthenticated()) {
        window.dispatchEvent(new CustomEvent('shams-connection-status', { detail: { online: false } }));
      }
      scheduleReconnect();
      return;
    }

    closeCurrentSource();
    const es = new EventSource(`${API_BASE_URL}/api/events?ticket=${encodeURIComponent(ticket)}`);
    currentSource = es;

    es.onopen = () => {
      reconnectAttempt = 0;
      window.dispatchEvent(new CustomEvent('shams-connection-status', { detail: { online: true } }));
    };

    es.onmessage = (event) => {
      reconnectAttempt = 0;
      window.dispatchEvent(new CustomEvent('shams-connection-status', { detail: { online: true } }));
      try {
        const data = JSON.parse(event.data);
        if (data.type === 'DB_CHANGE' && data.table) {
          window.dispatchEvent(new CustomEvent('shams-db-change', { detail: data.table }));
        } else if (data.type === 'job:updated' && data.job) {
          window.dispatchEvent(new CustomEvent('shams-job-updated', { detail: data.job }));
        }
      } catch (e) {
        console.error('[API] SSE parse error:', e);
      }
    };

    es.onerror = () => {
      // Close immediately so native EventSource never loops retrying an already-consumed ticket (401)
      es.close();
      if (currentSource === es) currentSource = null;
      if (disposed || !isAuthenticated()) return;

      void checkServerHealth().then((alive) => {
        if (!alive && !disposed && isAuthenticated()) {
          window.dispatchEvent(new CustomEvent('shams-connection-status', { detail: { online: false } }));
        }
        scheduleReconnect();
      });
    };
  };

  void connectWithTicket();

  return () => {
    disposed = true;
    if (reconnectTimer) {
      clearTimeout(reconnectTimer);
      reconnectTimer = null;
    }
    closeCurrentSource();
  };
}

// ─── Backups Client API ───────────────────────────────────────────────────

export interface BackupItem {
  id: string;
  fileName: string;
  filePath: string;
  size: number;
  sizeFormatted: string;
  createdAt: string;
  type: 'auto' | 'manual' | 'pre_restore';
  destinationsResults?: Array<{ status?: string; [key: string]: unknown }>;
  googleDriveUploadResult?: { success: boolean; error?: string };
}

export interface BackupDestination {
  id: string;
  name: string;
  path: string;
  type: 'local' | 'gdrive_folder' | 'external' | 'network';
  enabled: boolean;
  isDefault?: boolean;
  lastBackupTime?: string | null;
  lastStatus?: string | null;
}

export interface GoogleDriveCloudConfig {
  enabled: boolean;
  folderId?: string;
  serviceAccountEmail?: string;
  serviceAccountKey?: string;
  lastUploadTime?: string | null;
  lastUploadFile?: string | null;
  lastUploadStatus?: string | null;
}

export interface BackupConfig {
  autoBackupEnabled: boolean;
  time1: string;
  time2: string;
  customBackupFolder?: string | null;
  maxBackupsToKeep?: number;
  destinations?: BackupDestination[];
  googleDriveCloud?: GoogleDriveCloudConfig;
  lastBackupTime?: string | null;
  lastBackupFileName?: string | null;
  lastBackupType?: string | null;
}

export async function fetchBackupsList(): Promise<ApiResult<{ data: BackupItem[]; backupFolder: string; config: BackupConfig }>> {
  const res = await safeFetch<BackupItem[] | { data?: BackupItem[]; backupFolder?: string; config?: BackupConfig }>(`${API_BASE_URL}/api/backups`);
  
  if (res && res.success) {
    const payloadObj = res.data && !Array.isArray(res.data) ? res.data : undefined;
    const list = Array.isArray(res.data) ? res.data : (Array.isArray(payloadObj?.data) ? payloadObj.data : []);
    const folder = res.backupFolder || payloadObj?.backupFolder || '';
    const config = res.config || payloadObj?.config || { autoBackupEnabled: false, time1: '02:00', time2: '14:00' };
    return {
      success: true,
      data: {
        data: list,
        backupFolder: folder,
        config
      }
    };
  }
  return { success: false, error: res?.error || 'تعذر جلب قائمة النسخ الاحتياطية' };
}

export async function createNewBackup(type: 'manual' | 'auto' = 'manual'): Promise<ApiResult<BackupItem>> {
  const res = await safeFetch<BackupItem>(`${API_BASE_URL}/api/backups/create`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ type })
  });
  
  if (res && res.success) {
    const item: BackupItem = res.data || {
      id: String(res.id || ''),
      fileName: String(res.fileName || ''),
      filePath: String(res.filePath || ''),
      size: Number(res.size || 0),
      sizeFormatted: String(res.sizeFormatted || ''),
      createdAt: String(res.createdAt || ''),
      type,
    };
    return {
      success: true,
      data: item
    };
  }
  return { success: false, error: res?.error || 'فشل إنشاء النسخة الاحتياطية' };
}

export async function restoreBackupFile(fileName: string): Promise<ApiResult> {
  return safeFetch(`${API_BASE_URL}/api/backups/restore`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ fileName })
  });
}

export async function deleteBackupFile(fileName: string): Promise<ApiResult> {
  return safeFetch(`${API_BASE_URL}/api/backups/${encodeURIComponent(fileName)}`, {
    method: 'DELETE'
  });
}

export async function fetchBackupConfig(): Promise<ApiResult<{ data: BackupConfig; backupFolder: string }>> {
  return safeFetch(`${API_BASE_URL}/api/backups/config`);
}

export async function saveBackupConfig(cfg: Partial<BackupConfig>): Promise<ApiResult> {
  return safeFetch(`${API_BASE_URL}/api/backups/config`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(cfg)
  });
}

export async function openBackupFolder(): Promise<ApiResult> {
  return { success: false, error: 'فتح المجلد متاح فقط في الخادم المحلي أو إدارة الملفات المباشرة.' };
}

export async function changeBackupFolder(): Promise<ApiResult> {
  return { success: false, error: 'تغيير المجلد متاح فقط في إعدادات خادم النظام.' };
}

export async function pickBackupFolder(_title?: string): Promise<ApiResult<{ folderPath: string }>> {
  return { success: false, error: 'اختيار المجلدات عبر الواجهة المحلية غير مدعوم في المتصفح.' };
}

export async function testBackupDestination(folderPath: string): Promise<ApiResult<{ accessible: boolean }>> {
  return safeFetch(`${API_BASE_URL}/api/backups/test-destination`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ path: folderPath })
  });
}

export async function testGoogleDriveConfig(params: { email: string; key: string; folderId?: string }): Promise<ApiResult<{ message?: string }>> {
  return safeFetch(`${API_BASE_URL}/api/backups/test-gdrive`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(params)
  });
}

export async function detectGoogleDriveFolders(): Promise<ApiResult<string[]>> {
  return safeFetch(`${API_BASE_URL}/api/backups/detect-gdrive`);
}

export async function exportBackupFile(fileName: string): Promise<ApiResult> {
  // في المتصفح، يتم تنزيل الملف مباشرة عبر HTTP
  if (typeof window !== 'undefined') {
    window.open(`${API_BASE_URL}/api/backups/download/${encodeURIComponent(fileName)}`, '_blank');
  }
  return { success: true };
}

// ─── ZKTeco Biometric API ───────────────────────────────────────────────────

export interface ZKTecoSyncResponse {
  insertedLogsCount?: number;
  totalUsers?: number;
  activeUsersCount?: number;
  connectionMode?: string;
  device?: { serialNumber?: string };
  upsertedUsersCount?: number;
  purgedUsersCount?: number;
  deactivatedUsersCount?: number;
  [key: string]: unknown;
}

export interface ZKTecoStatsResponse {
  stats?: HRSyncStats;
  lastSync?: string;
  directSyncSupported?: boolean;
  mode?: string;
  connectedAgentsCount?: number;
  totalAgentsCount?: number;
  lastHeartbeatAt?: string | null;
  [key: string]: unknown;
}

export async function zkTestConnection(options?: string | { mode?: 'direct' | 'file'; ip?: string; port?: number; path?: string }): Promise<ApiResult<Record<string, unknown>>> {
  let query = '';
  if (typeof options === 'string') {
    query = `?path=${encodeURIComponent(options)}`;
  } else if (options) {
    const params = new URLSearchParams();
    if (options.mode) params.set('mode', options.mode);
    if (options.ip) params.set('ip', options.ip);
    if (options.port) params.set('port', String(options.port));
    if (options.path) params.set('path', options.path);
    query = `?${params.toString()}`;
  }
  return safeFetch<Record<string, unknown>>(`${API_BASE_URL}/api/zkteco/test${query}`);
}

export async function zkSyncAttendance(options?: {
  mode?: 'direct' | 'file';
  ip?: string;
  port?: number;
  path?: string;
  fullSync?: boolean;
  matchActiveOnly?: boolean;
  purgeMissing?: boolean;
  logsOnly?: boolean;
  syncEmployees?: boolean;
}): Promise<ApiResult<ZKTecoSyncResponse> & ZKTecoSyncResponse> {
  return safeFetch<ZKTecoSyncResponse>(`${API_BASE_URL}/api/zkteco/sync`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(options || {})
  }) as Promise<ApiResult<ZKTecoSyncResponse> & ZKTecoSyncResponse>;
}

export async function zkGetStats(): Promise<ApiResult<ZKTecoStatsResponse>> {
  return safeFetch<ZKTecoStatsResponse>(`${API_BASE_URL}/api/zkteco/stats`);
}

export { API_BASE_URL };
export * from './servicesApi';
export * from './storageApi';
