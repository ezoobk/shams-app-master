const GET_TIMEOUT_MS = 60_000;
const MIN_WRITE_TIMEOUT_MS = 45_000;
const MAX_WRITE_TIMEOUT_MS = 120_000;
const TEN_MEGABYTES = 10 * 1024 * 1024;
const ARABIC_CHAR_REGEX = /[\u0600-\u06FF]/;

function estimateBodyBytes(body: BodyInit): number {
  if (typeof body === 'string') {
    return typeof TextEncoder !== 'undefined' ? new TextEncoder().encode(body).byteLength : body.length;
  }
  if (typeof Blob !== 'undefined' && body instanceof Blob) {
    return body.size;
  }
  if (body instanceof ArrayBuffer) {
    return body.byteLength;
  }
  if (ArrayBuffer.isView(body)) {
    return body.byteLength;
  }
  if (typeof URLSearchParams !== 'undefined' && body instanceof URLSearchParams) {
    return body.toString().length;
  }
  if (typeof FormData !== 'undefined' && body instanceof FormData) {
    let total = 0;
    body.forEach((value) => {
      total += typeof value === 'string' ? value.length : value.size;
    });
    return total;
  }
  return 0;
}

/**
 * Computes a dynamic timeout: 60s for GET reads, and 45s-120s scaled by payload size for write/upload requests.
 */
export function getPayloadTimeoutMs(body?: BodyInit | null, method?: string): number {
  const normalizedMethod = method ? method.toUpperCase() : undefined;
  if (normalizedMethod === 'GET' || normalizedMethod === 'HEAD') {
    return GET_TIMEOUT_MS;
  }
  if (body === undefined || body === null) {
    return normalizedMethod === 'POST' || normalizedMethod === 'PUT' || normalizedMethod === 'PATCH'
      ? MIN_WRITE_TIMEOUT_MS
      : GET_TIMEOUT_MS;
  }

  const bytes = estimateBodyBytes(body);
  const ratio = Math.min(1, Math.max(0, bytes / TEN_MEGABYTES));
  return Math.round(MIN_WRITE_TIMEOUT_MS + ratio * (MAX_WRITE_TIMEOUT_MS - MIN_WRITE_TIMEOUT_MS));
}

/**
 * Returns true for live SSE stream URLs so client-side request timeouts are never applied to `/api/events`.
 */
export function isSseEventsUrl(url: string): boolean {
  return /\/api\/events(?:$|\?)/.test(url);
}

export interface ParsedApiErrorInfo {
  message: string;
  code?: string;
}

/**
 * Extracts `error` / `message` and `code` from an API response payload and translates 413/504/524 into clear Arabic.
 */
export function extractApiErrorInfo(status: number, payloadTextOrJson: unknown): ParsedApiErrorInfo {
  let serverMsg = '';
  let errorCode: string | undefined;
  let rawText = '';

  if (typeof payloadTextOrJson === 'string') {
    rawText = payloadTextOrJson.trim();
    if (rawText) {
      try {
        const parsed = JSON.parse(rawText) as Record<string, unknown>;
        if (parsed && typeof parsed === 'object') {
          if (typeof parsed.error === 'string' && parsed.error.trim()) serverMsg = parsed.error.trim();
          else if (typeof parsed.message === 'string' && parsed.message.trim()) serverMsg = parsed.message.trim();
          if (typeof parsed.code === 'string') errorCode = parsed.code;
        }
      } catch {
        // Non-JSON payload (plain text or proxy HTML error page)
      }
    }
  } else if (typeof payloadTextOrJson === 'object' && payloadTextOrJson !== null) {
    const rec = payloadTextOrJson as Record<string, unknown>;
    if (typeof rec.error === 'string' && rec.error.trim()) serverMsg = rec.error.trim();
    else if (typeof rec.message === 'string' && rec.message.trim()) serverMsg = rec.message.trim();
    if (typeof rec.code === 'string') errorCode = rec.code;
  }

  if (status === 413) {
    const hasArabic10Mb = serverMsg && ARABIC_CHAR_REGEX.test(serverMsg);
    return {
      message: hasArabic10Mb
        ? serverMsg
        : 'تجاوز الحد الأقصى لحجم الملف أو البيانات المسموح به (10MB). يرجى تقليص الحجم والمحاولة مجدداً.',
      code: errorCode,
    };
  }

  if (status === 504 || status === 524) {
    const hasArabicTimeout = serverMsg && ARABIC_CHAR_REGEX.test(serverMsg);
    return {
      message: hasArabicTimeout
        ? serverMsg
        : 'انتهت مهلة استجابة الخادم — تحقق من الاتصال وأعد المحاولة.',
      code: errorCode,
    };
  }

  if (serverMsg) {
    return { message: serverMsg, code: errorCode };
  }

  const looksLikeHtml = /^<(?:!doctype|html)\b/i.test(rawText);
  if (rawText && !looksLikeHtml) {
    return { message: `HTTP ${status}: ${rawText}`, code: errorCode };
  }

  return { message: `خطأ في استجابة الخادم (HTTP ${status})`, code: errorCode };
}

/**
 * Convenience wrapper returning only the formatted Arabic/server API error message.
 */
export function parseApiErrorMessage(status: number, payloadTextOrJson: unknown): string {
  return extractApiErrorInfo(status, payloadTextOrJson).message;
}

/**
 * Formats network and AbortError exceptions into clear Arabic user-facing messages.
 */
export function formatNetworkError(err: unknown): string {
  const errName =
    err instanceof Error
      ? err.name
      : typeof err === 'object' && err !== null && typeof (err as { name?: unknown }).name === 'string'
        ? String((err as { name: string }).name)
        : '';

  if (errName === 'AbortError') {
    return 'انتهت المهلة الزمنية للطلب. يرجى التحقق من الاتصال والمحاولة مجدداً.';
  }

  const errMessage = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  const trimmed = errMessage.trim();
  return trimmed
    ? `خطأ في الاتصال بالخادم: ${trimmed}`
    : 'تعذر الاتصال بالخادم. يرجى التحقق من اتصال الشبكة.';
}

let activeHealthCheckPromise: Promise<boolean> | null = null;

/**
 * Coalesces concurrent `/api/health` checks onto a single in-flight promise until it settles.
 */
export function inFlightHealthCheck(fetcher: () => Promise<boolean>): Promise<boolean> {
  if (activeHealthCheckPromise) {
    return activeHealthCheckPromise;
  }
  activeHealthCheckPromise = fetcher().finally(() => {
    activeHealthCheckPromise = null;
  });
  return activeHealthCheckPromise;
}
