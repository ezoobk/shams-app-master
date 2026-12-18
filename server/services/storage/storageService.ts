import path from 'node:path';
import { LocalStorageDriver } from './localStorageDriver';
import { S3StorageDriver } from './s3StorageDriver';
import {
  assertTenantKeyOwnership,
  buildTenantObjectKey,
  type ExportMimeType,
  MAX_SERVER_EXPORT_BYTES,
  type PresignUrlOptions,
  type StorageDriver,
  type StoragePutResult,
  TenantStorageError,
  validateAndDetectUploadBuffer,
} from './storageTypes';

const BASE64_DATA_URL_REGEX = /^data:([^;,]+);base64,([A-Za-z0-9+/=\s]+)$/;
export const RAW_STORAGE_URI_REGEX = /^storage:\/\/(tenants\/.+)$/i;
const DEFAULT_SIGNED_TTL_SECONDS = 900;

let cachedDriver: StorageDriver | null = null;
let cachedEnvSignature = '';

function resolveSignedTtl(): number {
  const parsed = Number.parseInt(process.env.STORAGE_SIGNED_TTL_SECONDS || '', 10);
  return Number.isFinite(parsed) && parsed >= 30 ? Math.min(parsed, 86400) : DEFAULT_SIGNED_TTL_SECONDS;
}

/**
 * Resolves active storage backend: S3 (R2/MinIO) when configured or mandatory in `production`;
 * local HMAC-signed driver outside `production` when `S3_*` is unset, or in production only with the
 * explicit `STORAGE_DRIVER=local` + `ALLOW_LOCAL_STORAGE_IN_PRODUCTION=true` + absolute `LOCAL_STORAGE_DIR`.
 */
export function getStorageDriver(): StorageDriver {
  const configuredMode = process.env.STORAGE_DRIVER?.trim().toLowerCase() ?? '';
  const bucket = process.env.S3_BUCKET?.trim() ?? '';
  const accessKeyId = process.env.S3_ACCESS_KEY_ID?.trim() ?? '';
  const secretAccessKey = process.env.S3_SECRET_ACCESS_KEY?.trim() ?? '';
  const endpoint = process.env.S3_ENDPOINT?.trim() ?? '';
  const region = process.env.S3_REGION?.trim() || 'auto';
  const forcePathStyle = process.env.S3_FORCE_PATH_STYLE !== 'false';
  const localDir = process.env.LOCAL_STORAGE_DIR?.trim() ?? '';
  const isProd = process.env.NODE_ENV === 'production';

  const sig = `${configuredMode}|${bucket}|${accessKeyId}|${endpoint}|${region}|${forcePathStyle}|${localDir}|${isProd}|${process.env.ALLOW_LOCAL_STORAGE_IN_PRODUCTION ?? ''}`;
  if (cachedDriver && cachedEnvSignature === sig) {
    return cachedDriver;
  }

  const hasS3Creds = Boolean(bucket && accessKeyId && secretAccessKey);
  if (configuredMode === 's3' || (configuredMode !== 'local' && hasS3Creds)) {
    if (!hasS3Creds) {
      throw new TenantStorageError(
        '[Storage] STORAGE_DRIVER=s3 يتطلب ضبط S3_BUCKET وS3_ACCESS_KEY_ID وS3_SECRET_ACCESS_KEY.',
        500
      );
    }
    cachedDriver = new S3StorageDriver({
      bucket,
      accessKeyId,
      secretAccessKey,
      endpoint: endpoint || undefined,
      region,
      forcePathStyle,
    });
    cachedEnvSignature = sig;
    return cachedDriver;
  }

  // A single server that backs up its own disk may opt in; containers must not, their disk is disposable.
  const localAllowedInProd =
    configuredMode === 'local' &&
    process.env.ALLOW_LOCAL_STORAGE_IN_PRODUCTION === 'true' &&
    path.isAbsolute(localDir);
  if (isProd && !localAllowedInProd) {
    throw new TenantStorageError(
      '[FATAL Storage] التخزين المحلي محظور في بيئة الإنتاج؛ يجب ضبط متغيرات S3/R2.',
      500
    );
  }

  cachedDriver = new LocalStorageDriver(localDir || undefined);
  cachedEnvSignature = sig;
  return cachedDriver;
}

export function resetStorageDriverCache(): void {
  cachedDriver = null;
  cachedEnvSignature = '';
}

export async function uploadTenantFileBuffer(
  tenantId: string,
  category: string,
  buffer: Buffer,
  declaredMime?: string
): Promise<StoragePutResult & { url: string }> {
  const { mimeType, ext } = validateAndDetectUploadBuffer(buffer, declaredMime);
  const storageKey = buildTenantObjectKey(tenantId, category, ext);
  const driver = getStorageDriver();
  await driver.putObject(storageKey, buffer, mimeType);
  const url = await driver.getPresignedUrl(storageKey, resolveSignedTtl());
  return {
    storageKey,
    storageUri: `storage://${storageKey}`,
    url,
    size: buffer.length,
    mimeType,
  };
}

/** Decodes a `data:<mime>;base64,...` URL into its bytes and declared MIME type. */
export function decodeBase64DataUrl(dataUrl: string): { buffer: Buffer; declaredMime: string } {
  const match = dataUrl.trim().match(BASE64_DATA_URL_REGEX);
  if (!match) {
    throw new TenantStorageError('صيغة Base64 Data URL غير صالحة.', 400);
  }
  return {
    declaredMime: match[1].trim().toLowerCase(),
    buffer: Buffer.from(match[2].replace(/\s+/g, ''), 'base64'),
  };
}

export async function uploadBase64DataUrl(
  tenantId: string,
  category: string,
  dataUrl: string
): Promise<StoragePutResult & { url: string }> {
  const { buffer, declaredMime } = decodeBase64DataUrl(dataUrl);
  return uploadTenantFileBuffer(tenantId, category, buffer, declaredMime);
}

export async function getTenantPresignedUrl(
  tenantId: string,
  keyOrUri: string,
  ttlSeconds?: number,
  options?: PresignUrlOptions
): Promise<{ key: string; storageUri: string; url: string; expiresInSeconds: number }> {
  const cleanKey = assertTenantKeyOwnership(tenantId, keyOrUri);
  const effectiveTtl = ttlSeconds ?? resolveSignedTtl();
  const url = await getStorageDriver().getPresignedUrl(cleanKey, effectiveTtl, options);
  return {
    key: cleanKey,
    storageUri: `storage://${cleanKey}`,
    url,
    expiresInSeconds: effectiveTtl,
  };
}

/**
 * Server-internal helper for background report exports (T4.1).
 * Never reachable from user upload routes (`/api/storage/upload` remains images/PDF only).
 * Writes UTF-8 BOM CSV, JSON, or PDF exclusively into `tenants/{tenantId}/exports/{jobId}.{ext}`.
 */
export async function uploadServerExportBuffer(
  tenantId: string,
  jobId: string,
  ext: 'csv' | 'json' | 'pdf',
  mimeType: ExportMimeType,
  buffer: Buffer,
  preferredFilename?: string
): Promise<StoragePutResult & { filename: string; mimeType: ExportMimeType }> {
  const safeJobId = jobId.trim().replace(/[^a-zA-Z0-9_-]/g, '');
  if (!safeJobId) {
    throw new TenantStorageError('معرف مهمة التصدير غير صالح.', 400);
  }
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new TenantStorageError('محتوى ملف التصدير فارغ.', 400);
  }
  if (buffer.length > MAX_SERVER_EXPORT_BYTES) {
    throw new TenantStorageError(
      'يتجاوز حجم ملف التصدير الحد الأقصى المسموح به (25 ميجابايت).',
      413
    );
  }
  const cleanKey = assertTenantKeyOwnership(
    tenantId,
    `tenants/${tenantId}/exports/${safeJobId}.${ext}`
  );
  await getStorageDriver().putObject(cleanKey, buffer, mimeType);
  const rawName = (preferredFilename || `shams-report-${safeJobId}.${ext}`).replace(/[^\w.-]/g, '_');
  const filename = rawName.toLowerCase().endsWith(`.${ext}`) ? rawName : `${rawName}.${ext}`;
  return {
    storageKey: cleanKey,
    storageUri: `storage://${cleanKey}`,
    size: buffer.length,
    mimeType,
    filename,
  };
}

function tryExtractSignedKey(rawStr: string, driver: StorageDriver): string | null {
  const trimmed = rawStr.trim();
  const localMatch = trimmed.match(/(?:^|https?:\/\/[^/]+)\/api\/storage\/signed\?([^#]+)/i);
  if (localMatch) {
    const params = new URLSearchParams(localMatch[1]);
    return params.get('key');
  }
  if (driver instanceof S3StorageDriver) {
    return driver.extractObjectKeyFromUrl(trimmed);
  }
  return null;
}

/**
 * Reverses pre-signed HTTP URLs back into canonical `storage://tenants/{tenantId}/...` URIs before DB write
 * and rejects any `storage://` or signed reference targeting another tenant (403 Cross-Tenant Guard).
 */
export function dehydrateSignedUrlsDeep<T>(tenantId: string, value: T): T {
  const driver = getStorageDriver();

  const walk = (node: unknown): unknown => {
    if (typeof node === 'string') {
      const rawUriMatch = node.trim().match(RAW_STORAGE_URI_REGEX);
      if (rawUriMatch) {
        const cleanKey = assertTenantKeyOwnership(tenantId, node);
        return `storage://${cleanKey}`;
      }
      if (node.trim().startsWith('tenants/')) {
        const cleanKey = assertTenantKeyOwnership(tenantId, node);
        return `storage://${cleanKey}`;
      }
      const signedKey = tryExtractSignedKey(node, driver);
      if (signedKey) {
        const cleanKey = assertTenantKeyOwnership(tenantId, signedKey);
        return `storage://${cleanKey}`;
      }
      return node;
    }
    if (Array.isArray(node)) {
      return node.map((item) => walk(item));
    }
    if (typeof node === 'object' && node !== null && !(node instanceof Date)) {
      const rec = node as Record<string, unknown>;
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(rec)) {
        if (k === 'storageKey' && typeof v === 'string' && v.trim() !== '') {
          out[k] = assertTenantKeyOwnership(tenantId, v);
        } else {
          out[k] = walk(v);
        }
      }
      if (typeof out.storageKey === 'string' && (!out.data || typeof out.data === 'string')) {
        out.data = `storage://${out.storageKey}`;
        out.hasData = true;
      }
      if ('url' in out && (typeof out.storageKey === 'string' || (typeof out.data === 'string' && out.data.startsWith('storage://')))) {
        delete out.url;
      }
      return out;
    }
    return node;
  };

  return walk(value) as T;
}

/**
 * Dehydrates pre-signed URLs AND offloads any remaining `data:*;base64,...` image/PDF payloads to
 * tenant-scoped object storage before persisting to PostgreSQL (`0` Base64 left in DB).
 */
export async function prepareStorageRefsForSave<T>(
  tenantId: string,
  category: string,
  value: T,
  /** Called with each embedded file's size before it is written (e.g. to reserve storage quota). */
  beforeUpload?: (bytes: number) => Promise<void>
): Promise<T> {
  const dehydrated = dehydrateSignedUrlsDeep(tenantId, value);

  const walk = async (node: unknown): Promise<unknown> => {
    if (typeof node === 'string') {
      if (BASE64_DATA_URL_REGEX.test(node.trim())) {
        const { buffer, declaredMime } = decodeBase64DataUrl(node);
        if (beforeUpload) await beforeUpload(buffer.length);
        const uploaded = await uploadTenantFileBuffer(tenantId, category, buffer, declaredMime);
        return uploaded.storageUri;
      }
      return node;
    }
    if (Array.isArray(node)) {
      const out: unknown[] = [];
      for (const item of node) {
        out.push(await walk(item));
      }
      return out;
    }
    if (typeof node === 'object' && node !== null && !(node instanceof Date)) {
      const rec = node as Record<string, unknown>;
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(rec)) {
        out[k] = await walk(v);
      }
      if (
        typeof out.data === 'string' &&
        out.data.startsWith('storage://') &&
        !out.storageKey
      ) {
        out.storageKey = out.data.slice('storage://'.length);
        out.hasData = true;
      }
      return out;
    }
    return node;
  };

  return (await walk(dehydrated)) as T;
}

/**
 * Hydrates `storage://tenants/...` references into fresh short-lived pre-signed URLs on read,
 * redacting/blocking any foreign-tenant storage reference cleanly (Cross-Tenant Read Guard).
 */
export async function hydrateSignedUrlsDeep<T>(tenantId: string, value: T): Promise<T> {
  const driver = getStorageDriver();
  const ttl = resolveSignedTtl();

  const signOwnedRef = async (ref: string): Promise<string | null> => {
    try {
      const cleanKey = assertTenantKeyOwnership(tenantId, ref);
      return await driver.getPresignedUrl(cleanKey, ttl);
    } catch {
      // Cross-tenant or malformed storage reference: never sign or expose foreign object
      return null;
    }
  };

  const walk = async (node: unknown): Promise<unknown> => {
    if (typeof node === 'string') {
      const trimmed = node.trim();
      if (RAW_STORAGE_URI_REGEX.test(trimmed) || trimmed.startsWith('tenants/')) {
        return await signOwnedRef(trimmed);
      }
      return node;
    }
    if (Array.isArray(node)) {
      const out: unknown[] = [];
      for (const item of node) {
        out.push(await walk(item));
      }
      return out;
    }
    if (typeof node === 'object' && node !== null && !(node instanceof Date)) {
      const rec = node as Record<string, unknown>;
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(rec)) {
        if (k === 'storageKey' && typeof v === 'string' && v.trim() !== '') {
          try {
            out[k] = assertTenantKeyOwnership(tenantId, v);
          } catch {
            out[k] = null;
          }
        } else {
          out[k] = await walk(v);
        }
      }
      if (typeof out.storageKey === 'string' && (!out.data || out.data === null)) {
        out.url = await signOwnedRef(out.storageKey);
      } else if (typeof out.data === 'string' && (out.data.startsWith('/api/storage/signed') || out.data.startsWith('https://') || out.data.startsWith('http://'))) {
        if (typeof out.storageKey === 'string') {
          out.url = out.data;
        }
      }
      return out;
    }
    return node;
  };

  return (await walk(value)) as T;
}
