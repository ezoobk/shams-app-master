import crypto from 'node:crypto';
import { isValidUuid } from '../../db/tenantContext';

export const MAX_STORAGE_FILE_BYTES = 10 * 1024 * 1024; // 10 MB
export const MAX_SERVER_EXPORT_BYTES = 25 * 1024 * 1024; // 25 MB server-generated exports

export type AllowedMimeType = 'image/png' | 'image/jpeg' | 'image/webp' | 'application/pdf';
export type ExportMimeType = 'text/csv; charset=utf-8' | 'application/json' | 'application/pdf';
export type StoredMimeType = AllowedMimeType | ExportMimeType;

export interface PresignUrlOptions {
  downloadFilename?: string;
}

const SERVER_EXPORT_KEY_REGEX =
  /^tenants\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/exports\/[A-Za-z0-9._-]+\.(csv|json|pdf)$/i;

/**
 * Resolves strict MIME type exclusively for server-generated report keys under `tenants/{id}/exports/`.
 */
export function resolveServerExportMime(key: string): ExportMimeType | null {
  const m = key.trim().match(SERVER_EXPORT_KEY_REGEX);
  if (!m) return null;
  const ext = m[1].toLowerCase();
  if (ext === 'csv') return 'text/csv; charset=utf-8';
  if (ext === 'json') return 'application/json';
  return 'application/pdf';
}

export const ALLOWED_MIME_TYPES = new Set<AllowedMimeType>([
  'image/png',
  'image/jpeg',
  'image/webp',
  'application/pdf',
]);

const MIME_TO_EXT: Record<AllowedMimeType, string> = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'image/webp': 'webp',
  'application/pdf': 'pdf',
};

const STORAGE_KEY_REGEX =
  /^tenants\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/([a-z0-9_-]{1,32})\/([A-Za-z0-9._-]{1,160})$/i;

const CATEGORY_REGEX = /^[a-z0-9_-]{1,32}$/;

export class TenantStorageError extends Error {
  public readonly statusCode: number;

  constructor(message: string, statusCode = 400) {
    super(message);
    this.name = 'TenantStorageError';
    this.statusCode = statusCode;
  }
}

export interface StoragePutResult {
  storageKey: string;
  storageUri: string;
  size: number;
  mimeType: StoredMimeType;
}

export interface StorageDriver {
  readonly driverName: 's3' | 'local';
  putObject: (key: string, body: Buffer, mimeType: StoredMimeType) => Promise<void>;
  getObjectBuffer: (key: string) => Promise<{ body: Buffer; mimeType: StoredMimeType } | null>;
  deleteObject: (key: string) => Promise<void>;
  getPresignedUrl: (key: string, ttlSeconds: number, options?: PresignUrlOptions) => Promise<string>;
}

/**
 * Normalizes a tenant storage category into a safe path segment (`[a-z0-9_-]`).
 */
export function sanitizeStorageCategory(rawCategory?: string): string {
  const clean = (rawCategory ?? 'attachments').trim().toLowerCase().replace(/[^a-z0-9_-]/g, '_');
  if (!clean || !CATEGORY_REGEX.test(clean)) {
    return 'attachments';
  }
  return clean.slice(0, 32);
}

/**
 * Generates an immutable tenant-prefixed object key (`tenants/{tenantId}/{category}/{uuid}.{ext}`).
 */
export function buildTenantObjectKey(
  tenantId: string,
  category: string,
  ext: string
): string {
  if (!isValidUuid(tenantId)) {
    throw new TenantStorageError('معرّف المستأجر غير صالح للتخزين السحابي.', 403);
  }
  const normalizedTenant = tenantId.trim().toLowerCase();
  const safeCategory = sanitizeStorageCategory(category);
  const cleanExt = ext.replace(/[^a-z0-9]/gi, '').toLowerCase() || 'bin';
  return `tenants/${normalizedTenant}/${safeCategory}/${crypto.randomUUID()}.${cleanExt}`;
}

/**
 * Verifies canonical object key format, rejects path traversal / foreign tenant references with 403,
 * and returns the clean object key (`tenants/{tenantId}/...`).
 */
export function assertTenantKeyOwnership(tenantId: string, keyOrUri: string): string {
  if (!isValidUuid(tenantId)) {
    throw new TenantStorageError('معرّف المستأجر غير صالح.', 403);
  }
  const raw = typeof keyOrUri === 'string' ? keyOrUri.trim() : '';
  const stripped = raw.startsWith('storage://') ? raw.slice('storage://'.length) : raw;

  if (!stripped || stripped.includes('..') || stripped.includes('\\') || stripped.includes('\0')) {
    throw new TenantStorageError('مفتاح الملف غير صالح أو يحتوي على مسار محظور.', 403);
  }

  const match = stripped.match(STORAGE_KEY_REGEX);
  if (!match) {
    throw new TenantStorageError('صيغة مفتاح التخزين السحابي غير صالحة.', 403);
  }

  const keyTenant = match[1].toLowerCase();
  const expectedTenant = tenantId.trim().toLowerCase();
  if (keyTenant !== expectedTenant) {
    throw new TenantStorageError('غير مصرح بالوصول إلى ملف تابع لمستأجر آخر (403 Forbidden).', 403);
  }

  return `tenants/${keyTenant}/${match[2].toLowerCase()}/${match[3]}`;
}

/**
 * Validates file size (`<= 10MB`), detects real format strictly from Magic Bytes (PNG/JPEG/WEBP/PDF),
 * blocks SVG/HTML and mismatched MIME claims, and returns verified MIME type + canonical extension.
 */
export function validateAndDetectUploadBuffer(
  buffer: Buffer,
  declaredMime?: string
): { mimeType: AllowedMimeType; ext: string } {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new TenantStorageError('الملف فارغ أو غير صالح للرفع.', 400);
  }
  if (buffer.length > MAX_STORAGE_FILE_BYTES) {
    throw new TenantStorageError('حجم الملف يتجاوز الحد الأقصى المسموح به (10 ميجابايت).', 400);
  }

  const normalizedDeclared = declaredMime?.split(';')[0]?.trim().toLowerCase();
  if (normalizedDeclared && !ALLOWED_MIME_TYPES.has(normalizedDeclared as AllowedMimeType)) {
    throw new TenantStorageError(
      `نوع الملف "${normalizedDeclared}" غير مسموح به. الأنواع المسموحة فقط: PNG, JPEG, WEBP, PDF.`,
      400
    );
  }

  let detected: AllowedMimeType | null = null;
  if (
    buffer.length >= 8 &&
    buffer[0] === 0x89 &&
    buffer[1] === 0x50 &&
    buffer[2] === 0x4e &&
    buffer[3] === 0x47 &&
    buffer[4] === 0x0d &&
    buffer[5] === 0x0a &&
    buffer[6] === 0x1a &&
    buffer[7] === 0x0a
  ) {
    detected = 'image/png';
  } else if (buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    detected = 'image/jpeg';
  } else if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    detected = 'image/webp';
  } else if (buffer.length >= 4 && buffer.subarray(0, 4).toString('ascii') === '%PDF') {
    detected = 'application/pdf';
  }

  if (!detected) {
    throw new TenantStorageError(
      'فشل التحقق من بصمة الملف (Magic Bytes): يُسمح فقط بملفات PNG, JPEG, WEBP, PDF الحقيقية.',
      400
    );
  }

  if (normalizedDeclared && normalizedDeclared !== detected) {
    throw new TenantStorageError('عدم تطابق نوع الملف المُعلن مع محتواه الفعلي.', 400);
  }

  return { mimeType: detected, ext: MIME_TO_EXT[detected] };
}
