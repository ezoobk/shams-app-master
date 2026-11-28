import { API_BASE_URL, getAuthToken, type ApiResult } from './client';
import { formatNetworkError, getPayloadTimeoutMs, parseApiErrorMessage } from './networkResilience';

export const MAX_CLIENT_STORAGE_BYTES = 10 * 1024 * 1024; // 10 MB

const ALLOWED_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'webp', 'pdf']);
const IMAGE_EXTENSIONS = new Set(['png', 'jpg', 'jpeg', 'webp']);
const ALLOWED_MIME_TYPES = new Set([
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
]);

const EXT_TO_MIME: Record<string, string> = {
  png: 'image/png',
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  webp: 'image/webp',
  pdf: 'application/pdf',
};

export interface UploadedStorageFile {
  storageKey: string;
  storageUri: string;
  url: string;
  size: number;
  mimeType: string;
}

export interface StoragePresignResult {
  key: string;
  storageUri: string;
  url: string;
  expiresInSeconds: number;
}

export interface UploadStorageOptions {
  imagesOnly?: boolean;
  endpointUrl?: string;
}

export interface BatchUploadedAttachment {
  name: string;
  type: string;
  data: string;
  storageKey?: string;
  size: number;
}

function getFileExtension(name: string): string {
  const parts = name.trim().toLowerCase().split('.');
  return parts.length > 1 ? parts[parts.length - 1] : '';
}

function resolveFileMimeType(file: File): string {
  const declared = (file.type || '').split(';')[0].trim().toLowerCase();
  if (declared) return declared;
  const ext = getFileExtension(file.name);
  return EXT_TO_MIME[ext] || '';
}

/**
 * Resolves a stored or signed relative `/api/...` URL against the active `API_BASE_URL`.
 */
export function resolveStorageAssetUrl(rawSrc?: string | null): string {
  if (!rawSrc) return '';
  const trimmed = rawSrc.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/api/')) {
    return `${API_BASE_URL}${trimmed}`;
  }
  return trimmed;
}

export function resolveAttachmentSource(
  att?: { data?: string | null; url?: string | null; storageKey?: string | null } | null
): string {
  if (!att) return '';
  const candidate = att.url || att.data || att.storageKey || '';
  return resolveStorageAssetUrl(candidate);
}

export function isImageAttachment(
  att?: { type?: string; data?: string; url?: string; storageKey?: string; name?: string } | null
): boolean {
  if (!att) return false;
  if (att.type?.toLowerCase().startsWith('image/')) return true;
  if (att.data?.startsWith('data:image/')) return true;
  const candidate = `${att.url || ''} ${att.data || ''} ${att.storageKey || ''} ${att.name || ''}`.toLowerCase();
  return /\.(png|jpe?g|webp)(\?|$|\s)/i.test(candidate);
}

export function isPdfAttachment(
  att?: { type?: string; data?: string; url?: string; storageKey?: string; name?: string } | null
): boolean {
  if (!att) return false;
  if (att.type?.toLowerCase() === 'application/pdf') return true;
  if (att.data?.startsWith('data:application/pdf')) return true;
  const candidate = `${att.url || ''} ${att.data || ''} ${att.storageKey || ''} ${att.name || ''}`.toLowerCase();
  return /\.pdf(\?|$|\s)/i.test(candidate);
}

/**
 * Validates file type (PNG/JPEG/WEBP/PDF) and size (`<= 10MB`) before uploading directly to `/api/storage/upload`.
 */
export async function uploadStorageFile(
  file: File,
  category: string,
  options: UploadStorageOptions = {}
): Promise<ApiResult<UploadedStorageFile>> {
  if (!file || file.size === 0) {
    return { success: false, error: 'الملف المختار فارغ أو غير صالح للرفع.' };
  }

  if (file.size > MAX_CLIENT_STORAGE_BYTES) {
    return {
      success: false,
      error: 'حجم الملف يتجاوز الحد الأقصى المسموح به (10 ميجابايت). يرجى اختيار ملف أصغر.',
    };
  }

  const ext = getFileExtension(file.name);
  const mimeType = resolveFileMimeType(file);
  const allowedSet = options.imagesOnly ? IMAGE_EXTENSIONS : ALLOWED_EXTENSIONS;

  if (!ALLOWED_MIME_TYPES.has(mimeType) || (ext && !allowedSet.has(ext))) {
    return {
      success: false,
      error: options.imagesOnly
        ? 'صيغة الصورة غير مدعومة. يُسمح فقط بصور PNG وJPEG وWEBP.'
        : 'نوع الملف غير مدعوم. يُسمح فقط بملفات PNG وJPEG وWEBP وPDF.',
    };
  }

  if (options.imagesOnly && mimeType === 'application/pdf') {
    return {
      success: false,
      error: 'هذا الحقل مخصص للصور فقط (PNG, JPEG, WEBP).',
    };
  }

  const headers = new Headers();
  const token = getAuthToken();
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }
  headers.set('Content-Type', mimeType);
  headers.set('X-File-Category', category);
  headers.set('X-File-Name', encodeURIComponent(file.name));

  const controller = new AbortController();
  const timeoutMs = getPayloadTimeoutMs(file, 'POST');
  const timeout = setTimeout(() => controller.abort(), timeoutMs);

  try {
    const targetUrl = options.endpointUrl
      ? `${API_BASE_URL}${options.endpointUrl}`
      : `${API_BASE_URL}/api/storage/upload?category=${encodeURIComponent(category)}`;
    const res = await fetch(
      targetUrl,
      {
        method: 'POST',
        headers,
        body: file,
        signal: controller.signal,
      }
    );
    clearTimeout(timeout);

    const rawText = await res.text();
    let json: ApiResult<UploadedStorageFile> = { success: false };
    try {
      json = JSON.parse(rawText) as ApiResult<UploadedStorageFile>;
    } catch {
      // Handled below via parseApiErrorMessage
    }
    if (!res.ok || !json.success || !json.data) {
      return {
        success: false,
        status: res.status,
        error: parseApiErrorMessage(res.status, rawText || json),
      };
    }

    return {
      success: true,
      data: {
        ...json.data,
        url: resolveStorageAssetUrl(json.data.url),
      },
    };
  } catch (err: unknown) {
    clearTimeout(timeout);
    return {
      success: false,
      error: formatNetworkError(err),
    };
  }
}

/**
 * Requests a fresh short-lived pre-signed URL for an existing tenant-owned storage key.
 */
export async function presignStorageKey(key: string): Promise<ApiResult<StoragePresignResult>> {
  const headers = new Headers();
  const token = getAuthToken();
  if (token) {
    headers.set('Authorization', `Bearer ${token}`);
  }

  try {
    const res = await fetch(
      `${API_BASE_URL}/api/storage/presign?key=${encodeURIComponent(key)}`,
      { method: 'GET', headers }
    );
    const json = (await res.json().catch(() => ({}))) as ApiResult<StoragePresignResult>;
    if (!res.ok || !json.success || !json.data) {
      return { success: false, status: res.status, error: json.error || 'تعذر توقيع رابط الملف' };
    }
    return {
      success: true,
      data: {
        ...json.data,
        url: resolveStorageAssetUrl(json.data.url),
      },
    };
  } catch (err: unknown) {
    return {
      success: false,
      error: err instanceof Error ? err.message : 'تعذر الاتصال بالخادم أثناء توقيع الرابط.',
    };
  }
}

/**
 * Downloads either a legacy `data:` asset or a signed HTTP/S3 URL cleanly with a proper filename.
 */
export async function downloadStorageAsset(rawSrc: string, fileName: string): Promise<void> {
  const src = resolveStorageAssetUrl(rawSrc);
  if (!src) return;

  if (src.startsWith('data:') || src.startsWith('blob:')) {
    const a = document.createElement('a');
    a.href = src;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return;
  }

  const res = await fetch(src);
  if (!res.ok) {
    throw new Error(`تعذر تحميل الملف (${res.status})`);
  }
  const blob = await res.blob();
  const objectUrl = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = objectUrl;
    a.download = fileName;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  } finally {
    setTimeout(() => URL.revokeObjectURL(objectUrl), 5000);
  }
}

/**
 * Uploads multiple files sequentially and aggregates successfully stored attachments plus Arabic errors.
 */
export async function uploadStorageFiles(
  files: FileList | File[],
  category: string,
  options: UploadStorageOptions = {}
): Promise<{ uploaded: BatchUploadedAttachment[]; errors: string[] }> {
  const uploaded: BatchUploadedAttachment[] = [];
  const errors: string[] = [];

  for (const file of Array.from(files)) {
    const res = await uploadStorageFile(file, category, options);
    if (!res.success || !res.data) {
      errors.push(`${file.name}: ${res.error || 'فشل الرفع'}`);
      continue;
    }
    uploaded.push({
      name: file.name,
      type: res.data.mimeType || file.type || 'application/octet-stream',
      data: res.data.url,
      storageKey: res.data.storageKey,
      size: res.data.size,
    });
  }

  return { uploaded, errors };
}

/**
 * Fetches an HTTP/signed PDF as an in-memory Blob URL so CSP sandboxed responses render cleanly in iframes.
 */
export async function fetchPdfBlobUrl(rawSrc: string, signal?: AbortSignal): Promise<string> {
  const resolved = resolveStorageAssetUrl(rawSrc);
  if (!resolved) throw new Error('رابط الملف غير صالح.');
  if (resolved.startsWith('data:') || resolved.startsWith('blob:')) return resolved;

  const res = await fetch(resolved, { signal });
  if (!res.ok) throw new Error(`تعذر تحميل ملف PDF (${res.status})`);
  const buffer = await res.arrayBuffer();
  return URL.createObjectURL(new Blob([buffer], { type: 'application/pdf' }));
}
