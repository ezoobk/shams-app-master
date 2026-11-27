import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import {
  resolveServerExportMime,
  type PresignUrlOptions,
  type StorageDriver,
  type StoredMimeType,
  validateAndDetectUploadBuffer,
} from './storageTypes';

export interface S3DriverConfig {
  endpoint?: string;
  region: string;
  bucket: string;
  accessKeyId: string;
  secretAccessKey: string;
  forcePathStyle: boolean;
}

/**
 * S3-compatible object storage driver backed by `@aws-sdk/client-s3` (Cloudflare R2 & MinIO).
 */
export class S3StorageDriver implements StorageDriver {
  public readonly driverName = 's3' as const;
  private readonly client: S3Client;
  private readonly bucket: string;
  private readonly endpointHost: string | null;

  constructor(config: S3DriverConfig) {
    this.bucket = config.bucket.trim();
    this.client = new S3Client({
      region: config.region || 'auto',
      endpoint: config.endpoint?.trim() || undefined,
      forcePathStyle: config.forcePathStyle,
      credentials: {
        accessKeyId: config.accessKeyId,
        secretAccessKey: config.secretAccessKey,
      },
    });

    if (config.endpoint?.trim()) {
      try {
        this.endpointHost = new URL(config.endpoint.trim()).host.toLowerCase();
      } catch {
        this.endpointHost = null;
      }
    } else {
      this.endpointHost = null;
    }
  }

  public async putObject(key: string, body: Buffer, mimeType: StoredMimeType): Promise<void> {
    await this.client.send(
      new PutObjectCommand({
        Bucket: this.bucket,
        Key: key,
        Body: body,
        ContentType: mimeType,
      })
    );
  }

  public async getObjectBuffer(
    key: string
  ): Promise<{ body: Buffer; mimeType: StoredMimeType } | null> {
    try {
      const out = await this.client.send(
        new GetObjectCommand({
          Bucket: this.bucket,
          Key: key,
        })
      );
      if (!out.Body) return null;
      const bytes = await out.Body.transformToByteArray();
      const buffer = Buffer.from(bytes);
      const exportMime = resolveServerExportMime(key);
      if (exportMime && exportMime !== 'application/pdf') {
        return { body: buffer, mimeType: exportMime };
      }
      const { mimeType } = validateAndDetectUploadBuffer(buffer);
      return { body: buffer, mimeType };
    } catch {
      return null;
    }
  }

  public async deleteObject(key: string): Promise<void> {
    await this.client.send(
      new DeleteObjectCommand({
        Bucket: this.bucket,
        Key: key,
      })
    );
  }

  public async getPresignedUrl(
    key: string,
    ttlSeconds: number,
    options?: PresignUrlOptions
  ): Promise<string> {
    const safeName = options?.downloadFilename?.replace(/[^A-Za-z0-9._-]/g, '_');
    const command = new GetObjectCommand({
      Bucket: this.bucket,
      Key: key,
      ...(safeName ? { ResponseContentDisposition: `attachment; filename="${safeName}"` } : {}),
    });
    return getSignedUrl(this.client, command, { expiresIn: ttlSeconds });
  }

  /**
   * Extracts `tenants/{tenantId}/...` key if a URL points to this configured S3 bucket/endpoint.
   */
  public extractObjectKeyFromUrl(rawUrl: string): string | null {
    try {
      const parsed = new URL(rawUrl);
      const host = parsed.host.toLowerCase();
      const matchesEndpoint =
        (this.endpointHost !== null && (host === this.endpointHost || host === `${this.bucket.toLowerCase()}.${this.endpointHost}`)) ||
        host.startsWith(`${this.bucket.toLowerCase()}.`);

      if (!matchesEndpoint) return null;

      const pathname = decodeURIComponent(parsed.pathname).replace(/^\/+/, '');
      const bucketPrefix = `${this.bucket}/`;
      const candidate = pathname.startsWith(bucketPrefix)
        ? pathname.slice(bucketPrefix.length)
        : pathname;

      return candidate.startsWith('tenants/') ? candidate : null;
    } catch {
      return null;
    }
  }
}
