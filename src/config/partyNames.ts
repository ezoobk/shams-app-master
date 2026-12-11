/**
 * Duplicate detection for customer / supplier names (shared by the server guard and the web forms).
 * "شركة السلام" and "السلام" produce the same key, so one business cannot be registered twice.
 */
/** Generic business words ignored when comparing names (already letter-normalized). */
const GENERIC_WORDS = new Set([
  'شركه', 'شركات', 'موسسه', 'مصنع', 'مصانع', 'محل', 'محلات', 'مجموعه', 'مكتب', 'ورشه', 'معرض',
  'متجر', 'مخازن', 'مخزن', 'تجاره', 'للتجاره', 'التجاريه', 'تجاريه', 'العامه', 'عامه', 'المحدوده',
  'محدوده', 'ذمم', 'السيد', 'السيده', 'الاستاذ', 'الحاج', 'company', 'co', 'ltd', 'llc',
  'inc', 'est', 'group', 'corp', 'factory', 'the',
]);

const LETTER_MAP: Record<string, string> = {
  'أ': 'ا',
  'إ': 'ا',
  'آ': 'ا',
  'ٱ': 'ا',
  'ة': 'ه',
  'ى': 'ي',
  'ؤ': 'و',
  'ئ': 'ي',
};

/** Arabic letter normalization: drop diacritics/tatweel and unify alef, ta marbuta, ya and hamza seats. */
export function normalizeArabicLetters(value: string): string {
  let out = '';
  for (const ch of String(value || '').toLowerCase()) {
    const code = ch.charCodeAt(0);
    if ((code >= 0x064b && code <= 0x065f) || code === 0x0670 || code === 0x0640) continue;
    if (code >= 0x0660 && code <= 0x0669) {
      out += String(code - 0x0660);
      continue;
    }
    out += LETTER_MAP[ch] ?? ch;
  }
  return out;
}

function stripArticle(token: string): string {
  if (token.length > 4 && token.startsWith('لل')) return token.slice(2);
  if (token.length > 3 && token.startsWith('ال')) return token.slice(2);
  return token;
}

function isWordChar(ch: string): boolean {
  return ch.toLowerCase() !== ch.toUpperCase() || (ch >= '0' && ch <= '9') || (ch >= 'ء' && ch <= 'ي');
}

/** Comparison key for a party name; equal keys mean "the same business". */
export function partyNameKey(name: string): string {
  const cleaned = Array.from(normalizeArabicLetters(name))
    .map((ch) => (isWordChar(ch) ? ch : ' '))
    .join('');
  const tokens = cleaned.split(' ').filter(Boolean);
  const meaningful = tokens.filter((t) => !GENERIC_WORDS.has(t)).map(stripArticle);
  const chosen = meaningful.length > 0 ? meaningful : tokens.map(stripArticle);
  return chosen.join('');
}

export interface NamedParty {
  id: string | number;
  name: string;
}

/** Another party (not `selfId`) whose name is the same business as `name`, if any. */
export function findDuplicateParty<T extends NamedParty>(
  name: string,
  parties: readonly T[],
  selfId?: string | number | null
): T | null {
  const key = partyNameKey(name);
  if (!key) return null;
  return parties.find((p) => String(p.id) !== String(selfId ?? '') && partyNameKey(p.name) === key) ?? null;
}

/** Parties whose names merely look alike (one key contains the other): a confirmation, not a block. */
export function findSimilarParties<T extends NamedParty>(
  name: string,
  parties: readonly T[],
  selfId?: string | number | null
): T[] {
  const key = partyNameKey(name);
  if (key.length < 3) return [];
  return parties.filter((p) => {
    if (String(p.id) === String(selfId ?? '')) return false;
    const other = partyNameKey(p.name);
    if (!other || other === key) return false;
    return other.length >= 3 && (other.includes(key) || key.includes(other));
  });
}
