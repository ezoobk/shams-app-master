import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { getJwtSecret } from '../../middleware/auth';
import {
  resolveServerExportMime,
  type PresignUrlOptions,
  type StorageDriver,
  type StoredMimeType,
  TenantStorageError,
  validateAndDetectUploadBuffer,
} from './storageTypes';

const TENANT_KEY_FORMAT =
  /^tenants\/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\/[a-z0-9_-]{1,32}\/[A-Za-z0-9._-]{1,160}$/i;

function computeLocalHmac(key: string, expiresAtMs: number): string {
  const secret = process.env.STORAGE_HMAC_SECRET?.trim() || getJwtSecret();
  return crypto
    .createHmac('sha256', `shams-local-storage-v1:${secret}`)
    .update(`${key}|${expiresAtMs}`)
    .digest('hex');
}

function timingSafeHexEquals(provided: string, expected: string): boolean {
  const bufA = Buffer.from(provided, 'utf8');
  const bufB = Buffer.from(expected, 'utf8');
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Local development storage driver storing tenant objects under `./storage/tenants/{tenant_id}/...`
 * with HMAC-SHA256 expiring URLs checked via `crypto.timingSafeEqual`.
 * Disabled in `NODE_ENV=production` by `storageService.ts` unless explicitly allowed (Fail-Closed).
 */
export class LocalStorageDriver implements StorageDriver {
  public readonly driverName = 'local' as const;
  private readonly rootDir: string;

  constructor(rootDir?: string) {
    this.rootDir = path.resolve(
      rootDir ?? (process.env.LOCAL_STORAGE_DIR?.trim() || path.join(process.cwd(), 'storage'))
    );
  }

  private resolveSafePath(key: string): string {
    if (!TENANT_KEY_FORMAT.test(key) || key.includes('..') || key.includes('\\')) {
      throw new TenantStorageError('مفتاح التخزين المحلي غير صالح.', 403);
    }
    const target = path.resolve(this.rootDir, ...key.split('/'));
    if (!target.startsWith(`${this.rootDir}${path.sep}`)) {
      throw new TenantStorageError('محاولة اختراق مسار التخزين مرفوضة.', 403);
    }
    return target;
  }

  public async putObject(key: string, body: Buffer, _mimeType: StoredMimeType): Promise<void> {
    const filePath = this.resolveSafePath(key);
    await fs.mkdir(path.dirname(filePath), { recursive: true });
    await fs.writeFile(filePath, body);
  }

  public async getObjectBuffer(
    key: string
  ): Promise<{ body: Buffer; mimeType: StoredMimeType } | null> {
    const filePath = this.resolveSafePath(key);
    try {
      const body = await fs.readFile(filePath);
      const exportMime = resolveServerExportMime(key);
      if (exportMime && exportMime !== 'application/pdf') {
        return { body, mimeType: exportMime };
      }
      const { mimeType } = validateAndDetectUploadBuffer(body);
      return { body, mimeType };
    } catch (err: unknown) {
      if ((err as { code?: string }).code === 'ENOENT') {
        return null;
      }
      throw err;
    }
  }

  public async deleteObject(key: string): Promise<void> {
    const filePath = this.resolveSafePath(key);
    await fs.rm(filePath, { force: true });
  }

  public async getPresignedUrl(
    key: string,
    ttlSeconds: number,
    options?: PresignUrlOptions
  ): Promise<string> {
    this.resolveSafePath(key);
    const exp = Date.now() + Math.max(30, ttlSeconds) * 1000;
    const sig = computeLocalHmac(key, exp);
    const dlParam = options?.downloadFilename
      ? `&dl=${encodeURIComponent(options.downloadFilename.replace(/[^A-Za-z0-9._-]/g, '_'))}`
      : '';
    return `/api/storage/signed?key=${encodeURIComponent(key)}&exp=${exp}&sig=${sig}${dlParam}`;
  }

  /**
   * Verifies HMAC query parameters in constant time (`crypto.timingSafeEqual`) before reading file bytes.
   */
  public verifySignedQuery(key: string, expRaw: string, sigRaw: string): string {
    if (!TENANT_KEY_FORMAT.test(key) || !/^\d+$/.test(expRaw) || !/^[0-9a-f]{64}$/i.test(sigRaw)) {
      throw new TenantStorageError('معاملات توقيع الرابط غير صالحة (403 Forbidden).', 403);
    }
    const expMs = Number(expRaw);
    if (!Number.isFinite(expMs) || expMs < Date.now()) {
      throw new TenantStorageError('انتهت صلاحية رابط التحميل الموقع (403 Forbidden).', 403);
    }
    const expectedSig = computeLocalHmac(key, expMs);
    if (!timingSafeHexEquals(sigRaw.toLowerCase(), expectedSig)) {
      throw new TenantStorageError('توقيع رابط التحميل غير صحيح (403 Forbidden).', 403);
    }
    return key;
  }
}
