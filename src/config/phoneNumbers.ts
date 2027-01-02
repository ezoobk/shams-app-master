/** Phone number rules shared by the web client and the API server. */

/** Latin digits, without the spaces, dashes, brackets and direction marks people type or paste. */
export function cleanPhone(raw: unknown): string {
  return String(raw ?? '')
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x660))
    .replace(/[\s\-().\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '');
}

export const LIBYAN_MOBILE_ERROR = 'رقم الهاتف يجب أن يكون 10 أرقام ويبدأ بـ 09، مثل 0912345678.';

export function isLibyanMobile(raw: unknown): boolean {
  return /^09\d{8}$/.test(cleanPhone(raw));
}

export const PARTY_PHONE_ERROR = 'رقم الهاتف يقبل أرقاماً فقط (من 6 إلى 15 رقماً)، رقم واحد في الخانة.';

/** A customer's phone is optional; landlines and foreign numbers (+ then digits) are fine, letters are not. */
export function isPartyPhone(raw: unknown): boolean {
  const phone = cleanPhone(raw);
  return phone === '' || /^\+?\d{6,15}$/.test(phone);
}
