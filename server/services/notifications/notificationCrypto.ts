import crypto from 'node:crypto';

const DEV_FALLBACK_ENCRYPTION_KEY = 'shams-dev-notifications-aes256-key-2026-change-in-production!';
const ENCRYPTED_PREFIX = 'v1:';
const ARABIC_INDIC_DIGITS = '٠١٢٣٤٥٦٧٨٩';
const EASTERN_ARABIC_DIGITS = '۰۱۲۳۴۵۶۷۸۹';

let warnedFallbackKey = false;

export class NotificationValidationError extends Error {
  readonly statusCode: number;
  readonly code: string;

  constructor(code: string, message: string, statusCode = 400) {
    super(message);
    this.name = 'NotificationValidationError';
    this.code = code;
    this.statusCode = statusCode;
  }
}

function resolveAes256Key(): Buffer {
  const configured = process.env.NOTIFICATIONS_ENCRYPTION_KEY?.trim() ?? '';
  if (!configured) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error(
        '[FATAL] متغير البيئة NOTIFICATIONS_ENCRYPTION_KEY مطلوب لتشفير بيانات مزودي الإشعارات في الإنتاج.'
      );
    }
    if (!warnedFallbackKey) {
      warnedFallbackKey = true;
      console.warn(
        '[Notifications] NOTIFICATIONS_ENCRYPTION_KEY not set; using local development fallback key.'
      );
    }
    return crypto.createHash('sha256').update(DEV_FALLBACK_ENCRYPTION_KEY).digest();
  }

  if (process.env.NODE_ENV === 'production' && configured.length < 16) {
    throw new Error(
      '[FATAL] قيمة NOTIFICATIONS_ENCRYPTION_KEY قصيرة جداً في بيئة الإنتاج (16 محرفاً على الأقل).'
    );
  }

  if (/^[0-9a-fA-F]{64}$/.test(configured)) {
    return Buffer.from(configured, 'hex');
  }
  try {
    const decoded = Buffer.from(configured, 'base64');
    if (decoded.length === 32 && decoded.toString('base64').replace(/=+$/, '') === configured.replace(/=+$/, '')) {
      return decoded;
    }
  } catch {
    // Fall back to deterministic SHA-256 derivation below.
  }
  return crypto.createHash('sha256').update(configured, 'utf8').digest();
}

/** Encrypts sensitive provider tokens/secrets with AES-256-GCM (`v1:iv:tag:cipher`). */
export function encryptNotificationSecret(plaintext: string): string {
  const clean = plaintext.trim();
  if (!clean) {
    throw new NotificationValidationError('EMPTY_SECRET', 'مفتاح أو توكن المزود فارغ.');
  }
  const key = resolveAes256Key();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([cipher.update(clean, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
  return `${ENCRYPTED_PREFIX}${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

/** Decrypts an AES-256-GCM encrypted notification provider secret. */
export function decryptNotificationSecret(payload: string): string {
  if (!payload || !payload.startsWith(ENCRYPTED_PREFIX)) {
    throw new Error('صيغة المفتاح المشفر غير صالحة.');
  }
  const parts = payload.slice(ENCRYPTED_PREFIX.length).split(':');
  if (parts.length !== 3) {
    throw new Error('ترويسة التشفير غير مكتملة.');
  }
  const [ivHex, tagHex, dataHex] = parts;
  const key = resolveAes256Key();
  const iv = Buffer.from(ivHex, 'hex');
  const tag = Buffer.from(tagHex, 'hex');
  const encrypted = Buffer.from(dataHex, 'hex');
  if (iv.length !== 12 || tag.length !== 16) {
    throw new Error('طول IV أو AuthTag غير صالح.');
  }
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
}

export function extractTokenLast4(plaintext: string): string {
  const clean = plaintext.trim();
  return clean.length >= 4 ? clean.slice(-4) : '****';
}

export function formatMaskedToken(tokenLast4: string | null | undefined): string | null {
  if (!tokenLast4) return null;
  return `***${tokenLast4}`;
}

function toAsciiDigits(raw: string): string {
  let out = '';
  for (const ch of raw) {
    const idxAr = ARABIC_INDIC_DIGITS.indexOf(ch);
    if (idxAr !== -1) {
      out += String(idxAr);
      continue;
    }
    const idxFa = EASTERN_ARABIC_DIGITS.indexOf(ch);
    if (idxFa !== -1) {
      out += String(idxFa);
      continue;
    }
    out += ch;
  }
  return out;
}

/**
 * Normalizes Libyan (`091...`, `092...`, `093...`, `094...`, `095...`, `00218...`, `+21809...`)
 * and valid international E.164 numbers into canonical `+<country><number>` format.
 */
export function normalizePhoneNumber(rawPhone: string): string {
  if (typeof rawPhone !== 'string' || !rawPhone.trim()) {
    throw new NotificationValidationError('INVALID_PHONE_NUMBER', 'رقم الهاتف المستلم مطلوب.');
  }

  const ascii = toAsciiDigits(rawPhone.trim());
  if (/[A-Za-z]/.test(ascii)) {
    throw new NotificationValidationError('INVALID_PHONE_NUMBER', 'صيغة رقم الهاتف تحتوي أحرفاً غير صالحة.');
  }

  const hasPlus = ascii.startsWith('+');
  const digits = ascii.replace(/\D/g, '');
  if (!digits) {
    throw new NotificationValidationError('INVALID_PHONE_NUMBER', 'صيغة رقم الهاتف غير صالحة.');
  }

  let normalized = '';
  if (!hasPlus && digits.startsWith('00218')) {
    normalized = `+218${digits.slice(5)}`;
  } else if (!hasPlus && digits.startsWith('00') && digits.length > 9) {
    normalized = `+${digits.slice(2)}`;
  } else if (digits.startsWith('218')) {
    normalized = `+${digits}`;
  } else if (!hasPlus && /^09[1-9]\d{7}$/.test(digits)) {
    normalized = `+218${digits.slice(1)}`;
  } else if (!hasPlus && /^9[1-9]\d{7}$/.test(digits)) {
    normalized = `+218${digits}`;
  } else if (hasPlus) {
    normalized = `+${digits}`;
  } else {
    throw new NotificationValidationError(
      'INVALID_PHONE_NUMBER',
      'صيغة رقم الهاتف غير صالحة. استخدم الصيغة الليبية (مثل 091xxxxxxx) أو الدولية (+218...).'
    );
  }

  // Handle common mistake `+218091xxxxxxx` -> `+21891xxxxxxx`
  if (/^\+2180(9\d{8})$/.test(normalized)) {
    normalized = normalized.replace(/^\+2180/, '+218');
  }

  if (normalized.startsWith('+218')) {
    if (!/^\+218(9[1-9]\d{7}|[2-8]\d{7,8})$/.test(normalized)) {
      throw new NotificationValidationError(
        'INVALID_PHONE_NUMBER',
        'رقم الهاتف الليبي غير مكتمل أو غير صالح (يجب أن يكون +2189xxxxxxxx).'
      );
    }
    return normalized;
  }

  if (!/^\+[1-9]\d{7,14}$/.test(normalized)) {
    throw new NotificationValidationError(
      'INVALID_PHONE_NUMBER',
      'رقم الهاتف الدولي غير صالح وفق معيار E.164.'
    );
  }
  return normalized;
}

export function tryNormalizePhoneNumber(rawPhone: string | null | undefined): string | null {
  if (!rawPhone) return null;
  try {
    return normalizePhoneNumber(rawPhone);
  } catch {
    return null;
  }
}

/** Strips secrets, Bearer tokens, and host stack frames from error strings before DB/log storage. */
export function sanitizeNotificationError(err: unknown, secrets: string[] = []): string {
  const raw = err instanceof Error ? err.message : String(err || 'تعذر إرسال الإشعار.');
  let firstLine = raw.split(/\r?\n/)[0].trim();
  if (!firstLine) return 'تعذر إرسال الإشعار عبر المزود.';

  for (const secret of secrets) {
    const clean = secret.trim();
    if (clean.length >= 4) {
      firstLine = firstLine.split(clean).join('[REDACTED]');
    }
  }
  firstLine = firstLine.replace(/\bBearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [REDACTED]');

  if (/(\bat\s+\S+\s*\(|[A-Za-z]:\\|\/server\/|\/app\/|node_modules)/i.test(firstLine)) {
    return 'تعذر إرسال الإشعار بسبب خطأ داخلي في الاتصال بالمزود.';
  }
  return firstLine.slice(0, 240);
}
