import dns from 'node:dns/promises';
import net from 'node:net';
import { NotificationValidationError } from './notificationCrypto';

export interface SsrfValidationOptions {
  allowHttpForTest?: boolean;
  lookupAll?: (hostname: string) => Promise<Array<{ address: string; family: number }>>;
}

function parseIpv4Octets(ip: string): [number, number, number, number] | null {
  const parts = ip.split('.');
  if (parts.length !== 4) return null;
  const nums: number[] = [];
  for (const part of parts) {
    if (!/^\d{1,3}$/.test(part)) return null;
    const n = Number.parseInt(part, 10);
    if (!Number.isInteger(n) || n < 0 || n > 255) return null;
    nums.push(n);
  }
  return [nums[0], nums[1], nums[2], nums[3]];
}

function isRestrictedIpv4(ip: string): boolean {
  const octets = parseIpv4Octets(ip);
  if (!octets) return true;
  const [a, b] = octets;
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // 10.0.0.0/8
  if (a === 100 && b >= 64 && b <= 127) return true; // 100.64.0.0/10 CGNAT
  if (a === 127) return true; // 127.0.0.0/8 loopback
  if (a === 169 && b === 254) return true; // 169.254.0.0/16 link-local & cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // 172.16.0.0/12
  if (a === 192 && b === 168) return true; // 192.168.0.0/16
  if (a === 192 && b === 0) return true; // 192.0.0.0/24 / TEST-NET-1
  if (a === 198 && (b === 18 || b === 19)) return true; // 198.18.0.0/15 benchmarking
  if (a >= 224) return true; // Multicast & reserved
  return false;
}

function extractEmbeddedIpv4FromIpv6(normalizedIp: string): string | null {
  if (!normalizedIp.startsWith('::ffff:')) return null;
  const suffix = normalizedIp.slice('::ffff:'.length);
  if (net.isIPv4(suffix)) return suffix;
  const hexGroups = suffix.split(':');
  if (hexGroups.length === 2 && /^[0-9a-f]{1,4}$/i.test(hexGroups[0]) && /^[0-9a-f]{1,4}$/i.test(hexGroups[1])) {
    const hi = Number.parseInt(hexGroups[0], 16);
    const lo = Number.parseInt(hexGroups[1], 16);
    return `${(hi >> 8) & 0xff}.${hi & 0xff}.${(lo >> 8) & 0xff}.${lo & 0xff}`;
  }
  return null;
}

export function isPrivateOrReservedIp(rawIp: string): boolean {
  const clean = rawIp.trim().toLowerCase().replace(/%.+$/, '');
  const version = net.isIP(clean);
  if (version === 4) {
    return isRestrictedIpv4(clean);
  }
  if (version !== 6) {
    return true;
  }

  const mappedIpv4 = extractEmbeddedIpv4FromIpv6(clean);
  if (mappedIpv4) {
    return isRestrictedIpv4(mappedIpv4);
  }
  if (clean === '::' || clean === '::1') return true;
  const firstSegment = clean.split(':')[0] || '';
  if (/^fe[89ab][0-9a-f]?$/i.test(firstSegment)) return true; // fe80::/10 link-local
  if (/^f[cd][0-9a-f]{0,2}$/i.test(firstSegment)) return true; // fc00::/7 ULA
  if (/^ff[0-9a-f]{0,2}$/i.test(firstSegment)) return true; // ff00::/8 multicast
  return false;
}

/**
 * Validates an outbound webhook URL against SSRF (`https:` enforced outside explicit test overrides,
 * credentials forbidden, and all resolved DNS A/AAAA IPs checked against private/link-local ranges).
 */
export async function assertSafeExternalUrl(
  rawUrl: string,
  options: SsrfValidationOptions = {}
): Promise<URL> {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new NotificationValidationError('INVALID_GATEWAY_URL', 'رابط بوابة الرسائل غير صالح.');
  }

  if (parsed.username || parsed.password) {
    throw new NotificationValidationError(
      'SSRF_CREDENTIALS_FORBIDDEN',
      'يُمنع تضمين اسم مستخدم أو كلمة مرور داخل رابط بوابة الرسائل.'
    );
  }

  const protocol = parsed.protocol.toLowerCase();
  if (protocol !== 'https:' && !(options.allowHttpForTest === true && protocol === 'http:')) {
    throw new NotificationValidationError(
      'SSRF_HTTPS_REQUIRED',
      'يجب أن يستخدم رابط بوابة الرسائل بروتوكول HTTPS الآمن فقط.'
    );
  }

  const hostname = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!hostname) {
    throw new NotificationValidationError('INVALID_GATEWAY_URL', 'اسم المضيف في الرابط مفقود.');
  }

  if (
    !options.allowHttpForTest &&
    (hostname === 'localhost' || hostname.endsWith('.localhost') || hostname.endsWith('.local') || hostname.endsWith('.internal'))
  ) {
    throw new NotificationValidationError(
      'SSRF_BLOCKED_HOST',
      'يُمنع الاتصال بعناوين الشبكة المحلية أو الداخلية (SSRF Protection).'
    );
  }

  if (net.isIP(hostname) !== 0) {
    if (isPrivateOrReservedIp(hostname)) {
      throw new NotificationValidationError(
        'SSRF_BLOCKED_IP',
        'عناوين IP المحلية أو الخاصة أو Metadata محظورة أمنياً (SSRF Protection).'
      );
    }
    return parsed;
  }

  let addresses: Array<{ address: string; family: number }>;
  try {
    const lookupFn =
      options.lookupAll ??
      (async (host: string) => dns.lookup(host, { all: true, verbatim: true }));
    addresses = await lookupFn(hostname);
  } catch {
    throw new NotificationValidationError(
      'DNS_RESOLUTION_FAILED',
      'تعذر التحقق من نطاق بوابة الرسائل عبر DNS.'
    );
  }

  if (!Array.isArray(addresses) || addresses.length === 0) {
    throw new NotificationValidationError(
      'DNS_RESOLUTION_EMPTY',
      'نطاق بوابة الرسائل لا يشير إلى أي عنوان IP خارجي صالح.'
    );
  }

  for (const addr of addresses) {
    if (isPrivateOrReservedIp(addr.address)) {
      throw new NotificationValidationError(
        'SSRF_BLOCKED_IP',
        'رفض الاتصال لأن النطاق يشير إلى عنوان IP خاص أو محلي (SSRF Protection).'
      );
    }
  }

  return parsed;
}
