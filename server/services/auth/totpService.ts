import crypto from 'node:crypto';
import { PLATFORM_NAME_EN } from '../../../src/config/platformBrand';

const BASE32_ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
const BACKUP_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ENCRYPTED_PREFIX = 'v1:';
const DEV_FALLBACK_TOTP_KEY = 'shams-dev-totp-aes256-key-2026-change-in-production!';

let warnedFallbackTotpKey = false;

function resolveTotpEncryptionKey(): Buffer {
  const configured = process.env.TOTP_ENCRYPTION_KEY?.trim() ?? '';
  if (!configured) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error(
        '[FATAL] متغير البيئة TOTP_ENCRYPTION_KEY مطلوب لتشفير أسرار التحقق بخطوتين في الإنتاج.'
      );
    }
    if (!warnedFallbackTotpKey) {
      warnedFallbackTotpKey = true;
      console.warn('[Auth 2FA] TOTP_ENCRYPTION_KEY not set; using local development fallback key.');
    }
    return crypto.createHash('sha256').update(DEV_FALLBACK_TOTP_KEY).digest();
  }
  if (process.env.NODE_ENV === 'production' && configured.length < 16) {
    throw new Error('[FATAL] قيمة TOTP_ENCRYPTION_KEY قصيرة جداً في الإنتاج (16 محرفاً على الأقل).');
  }
  if (/^[0-9a-fA-F]{64}$/.test(configured)) {
    return Buffer.from(configured, 'hex');
  }
  return crypto.createHash('sha256').update(configured, 'utf8').digest();
}

export function encodeBase32(buf: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = '';
  for (const byte of buf) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

export function decodeBase32(rawBase32: string): Buffer {
  const clean = rawBase32.toUpperCase().replace(/[\s=-]/g, '');
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const ch of clean) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx === -1) {
      throw new Error('مفتاح Base32 غير صالح.');
    }
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

export function generateTotpSecret(): string {
  return encodeBase32(crypto.randomBytes(20));
}

export function encryptTotpSecret(base32Secret: string): string {
  const key = resolveTotpEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(base32Secret, 'utf8'), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${ENCRYPTED_PREFIX}${iv.toString('hex')}:${tag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptTotpSecret(payload: string): string {
  if (!payload.startsWith(ENCRYPTED_PREFIX)) {
    throw new Error('صيغة سر TOTP المشفر غير صالحة.');
  }
  const [ivHex, tagHex, dataHex] = payload.slice(ENCRYPTED_PREFIX.length).split(':');
  if (!ivHex || !tagHex || !dataHex) {
    throw new Error('ترويسة سر TOTP غير مكتملة.');
  }
  const key = resolveTotpEncryptionKey();
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  return Buffer.concat([
    decipher.update(Buffer.from(dataHex, 'hex')),
    decipher.final(),
  ]).toString('utf8');
}

export function generateTotpTokenForStep(base32Secret: string, step: number): string {
  const keyBuf = decodeBase32(base32Secret);
  const counterBuf = Buffer.alloc(8);
  const high = Math.floor(step / 0x100000000);
  const low = step >>> 0;
  counterBuf.writeUInt32BE(high, 0);
  counterBuf.writeUInt32BE(low, 4);

  const hmac = crypto.createHmac('sha1', keyBuf).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary =
    ((hmac[offset] & 0x7f) << 24) |
    ((hmac[offset + 1] & 0xff) << 16) |
    ((hmac[offset + 2] & 0xff) << 8) |
    (hmac[offset + 3] & 0xff);
  return String(binary % 1_000_000).padStart(6, '0');
}

export function generateTotpToken(
  base32Secret: string,
  timestampMs = Date.now(),
  stepSeconds = 30
): string {
  const step = Math.floor(timestampMs / 1000 / stepSeconds);
  return generateTotpTokenForStep(base32Secret, step);
}

export interface TotpVerifyResult {
  valid: boolean;
  matchedStep: number | null;
  replayRejected: boolean;
}

/**
 * Verifies a 6-digit RFC 6238 TOTP code using a ±1 time step window (30s step),
 * `crypto.timingSafeEqual`, and strict anti-replay check against `lastUsedStep`.
 */
export function verifyTotpCode(
  base32Secret: string,
  candidateCode: string,
  lastUsedStep: number | null = null,
  timestampMs = Date.now(),
  stepSeconds = 30
): TotpVerifyResult {
  const normalized = candidateCode.replace(/\s+/g, '');
  if (!/^\d{6}$/.test(normalized)) {
    return { valid: false, matchedStep: null, replayRejected: false };
  }
  const providedBuf = Buffer.from(normalized, 'utf8');
  const currentStep = Math.floor(timestampMs / 1000 / stepSeconds);

  for (const delta of [-1, 0, 1]) {
    const candidateStep = currentStep + delta;
    if (candidateStep < 0) continue;
    const expectedToken = generateTotpTokenForStep(base32Secret, candidateStep);
    const expectedBuf = Buffer.from(expectedToken, 'utf8');
    if (expectedBuf.length === providedBuf.length && crypto.timingSafeEqual(expectedBuf, providedBuf)) {
      if (lastUsedStep !== null && candidateStep <= lastUsedStep) {
        return { valid: false, matchedStep: null, replayRejected: true };
      }
      return { valid: true, matchedStep: candidateStep, replayRejected: false };
    }
  }
  return { valid: false, matchedStep: null, replayRejected: false };
}

export function buildOtpAuthUrl(
  accountLabel: string,
  base32Secret: string,
  issuer = PLATFORM_NAME_EN
): string {
  const safeIssuer = encodeURIComponent(issuer);
  const safeLabel = encodeURIComponent(accountLabel);
  return `otpauth://totp/${safeIssuer}:${safeLabel}?secret=${base32Secret}&issuer=${safeIssuer}&algorithm=SHA1&digits=6&period=30`;
}

export function normalizeBackupCode(rawCode: string): string {
  return rawCode.toUpperCase().replace(/[^A-Z0-9]/g, '');
}

export function hashBackupCode(rawCode: string): string {
  const key = resolveTotpEncryptionKey();
  const normalized = normalizeBackupCode(rawCode);
  return crypto.createHmac('sha256', key).update(normalized, 'utf8').digest('hex');
}

/** Generates 8 human-readable backup recovery codes (`XXXX-XXXX`) and their HMAC-SHA256 digests. */
export function generateBackupCodes(): { codes: string[]; hashes: string[] } {
  const codes: string[] = [];
  const hashes: string[] = [];
  for (let i = 0; i < 8; i += 1) {
    const bytes = crypto.randomBytes(8);
    let raw = '';
    for (let j = 0; j < 8; j += 1) {
      raw += BACKUP_ALPHABET[bytes[j] % BACKUP_ALPHABET.length];
    }
    const formatted = `${raw.slice(0, 4)}-${raw.slice(4, 8)}`;
    codes.push(formatted);
    hashes.push(hashBackupCode(formatted));
  }
  return { codes, hashes };
}

/** Matches a backup code in constant time against stored HMAC-SHA256 digests and returns matched index. */
export function matchAndConsumeBackupCode(
  candidateCode: string,
  storedHashes: string[]
): { matched: boolean; remainingHashes: string[] } {
  const clean = normalizeBackupCode(candidateCode);
  if (clean.length < 8 || storedHashes.length === 0) {
    return { matched: false, remainingHashes: storedHashes };
  }
  const candidateDigest = Buffer.from(hashBackupCode(clean), 'hex');
  let matchedIdx = -1;
  for (let i = 0; i < storedHashes.length; i += 1) {
    const storedBuf = Buffer.from(storedHashes[i], 'hex');
    if (storedBuf.length === candidateDigest.length && crypto.timingSafeEqual(storedBuf, candidateDigest)) {
      if (matchedIdx === -1) matchedIdx = i;
    }
  }
  if (matchedIdx === -1) {
    return { matched: false, remainingHashes: storedHashes };
  }
  const remainingHashes = storedHashes.filter((_, idx) => idx !== matchedIdx);
  return { matched: true, remainingHashes };
}
