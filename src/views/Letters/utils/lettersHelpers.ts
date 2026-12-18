import type { User } from '../../../context/AuthContext';
import type { ExportFilters } from '../../../components/ui/ExportFilterModal';
import type { Customer, Letter, LetterBlock } from '../../../types';
import type { LegacyLetterFormState, LetterFormState, LetterSortConfig } from '../types';
import { localDateISO } from '../../../utils/localDate';

/** Builds initial letter editor form state seeded with the current user's signatory metadata. */
export function createDefaultLetterForm(currentUser?: User | null): LetterFormState {
  return {
    subject: '',
    customerId: '',
    customerName: '',
    senderUserId: currentUser?.id || '',
    senderName: currentUser?.displayName || currentUser?.username || '',
    senderTitle: currentUser?.jobTitle || 'المدير العام',
    senderSignature: currentUser?.signature || '',
    senderStamp: currentUser?.stamp || '',
    blocks: [],
  };
}

/** Builds initial state for the legacy external letter import modal. */
export function createDefaultLegacyLetterForm(): LegacyLetterFormState {
  return {
    id: '',
    date: localDateISO(),
    customerName: '',
    subject: '',
  };
}

/** Safely parses a date string into an epoch timestamp, returning 0 when absent or invalid. */
function toSafeTimestamp(value?: string | null): number {
  if (!value) return 0;
  const parsed = new Date(value).getTime();
  return Number.isFinite(parsed) ? parsed : 0;
}

/** Filters letters by search term (id, customerName/to, subject) and sorts according to config. */
export function filterAndSortLetters(
  letters: Letter[] | null | undefined,
  searchTerm: string,
  sortConfig: LetterSortConfig,
): Letter[] {
  if (!Array.isArray(letters)) return [];

  const term = String(searchTerm || '').trim().toLowerCase();

  const filtered = term
    ? letters.filter((letter) => {
        if (!letter) return false;
        const idMatch = String(letter.id || '').toLowerCase().includes(term);
        const toMatch = String(letter.customerName || letter.to || '').toLowerCase().includes(term);
        const subjMatch = String(letter.subject || '').toLowerCase().includes(term);
        return idMatch || toMatch || subjMatch;
      })
    : letters.filter((letter): letter is Letter => Boolean(letter));

  const directionFactor = sortConfig?.direction === 'asc' ? 1 : -1;
  const sortKey = sortConfig?.key || 'date';

  return [...filtered].sort((a, b) => {
    let valA: string | number = '';
    let valB: string | number = '';

    switch (sortKey) {
      case 'id':
        valA = String(a?.id || '');
        valB = String(b?.id || '');
        break;
      case 'customerName':
        valA = String(a?.customerName || a?.to || '');
        valB = String(b?.customerName || b?.to || '');
        break;
      case 'subject':
        valA = String(a?.subject || '');
        valB = String(b?.subject || '');
        break;
      case 'date':
      default:
        valA = toSafeTimestamp(a?.date);
        valB = toSafeTimestamp(b?.date);
        break;
    }

    if (valA < valB) return -1 * directionFactor;
    if (valA > valB) return 1 * directionFactor;
    return 0;
  });
}

/** Filters letters by optional inclusive export date boundaries. */
export function filterLettersForExport(
  letters: Letter[] | null | undefined,
  filters: Pick<ExportFilters, 'dateFrom' | 'dateTo'>,
): Letter[] {
  if (!Array.isArray(letters)) return [];

  const fromTime = filters?.dateFrom ? toSafeTimestamp(filters.dateFrom) : null;
  const toTime = filters?.dateTo ? toSafeTimestamp(`${filters.dateTo}T23:59:59`) : null;

  return letters.filter((letter) => {
    if (!letter) return false;
    if (!fromTime && !toTime) return true;
    const itemTime = toSafeTimestamp(letter.date);
    if (!itemTime) return false;
    if (fromTime && itemTime < fromTime) return false;
    if (toTime && itemTime > toTime) return false;
    return true;
  });
}

/** Formats letter records into an RTL-compatible Excel header + row matrix. */
export function buildLetterExportRows(letters: Letter[] | null | undefined): {
  headers: string[];
  rows: string[][];
} {
  const headers = ['الرقم الإشاري', 'التاريخ', 'إلى (الجهة)', 'الموضوع'];
  if (!Array.isArray(letters)) return { headers, rows: [] };

  const rows = letters
    .filter((letter): letter is Letter => Boolean(letter))
    .map((letter) => {
      const ts = toSafeTimestamp(letter.date);
      const formattedDate = ts ? new Date(ts).toLocaleDateString('en-GB') : '';
      return [
        letter.id || '',
        formattedDate,
        letter.customerName || letter.to || '',
        letter.subject || '',
      ];
    });

  return { headers, rows };
}

/** Validates required fields for creating/updating a letter. */
export function validateLetterForm(
  form: Pick<LetterFormState, 'subject' | 'customerId' | 'customerName'>,
): string | null {
  if (!String(form.subject || '').trim() || (!form.customerId && !String(form.customerName || '').trim())) {
    return 'الرجاء إدخال الموضوع والزبون.';
  }
  return null;
}

/** Validates required fields for importing an external legacy letter record. */
export function validateLegacyLetterForm(form: LegacyLetterFormState, autoId: boolean): string | null {
  if ((!autoId && !String(form.id || '').trim()) || !String(form.customerName || '').trim() || !String(form.subject || '').trim() || !form.date) {
    return 'الرجاء إدخال جميع الحقول المطلوبة.';
  }
  return null;
}

/** Formats a letter date for table/card display using ar-LY locale. */
export function formatLetterDateDisplay(date?: string | null): string {
  const ts = toSafeTimestamp(date);
  return ts ? new Date(ts).toLocaleDateString('ar-LY') : '—';
}

/** Maps a letter block type key to its Arabic section label. */
export function getLetterBlockLabel(type: LetterBlock['type'] | string): string {
  switch (type) {
    case 'header':
      return 'عنوان رئيسي';
    case 'text':
      return 'نص عادي';
    case 'table':
      return 'جدول بيانات';
    case 'list':
      return 'قائمة نقطية';
    default:
      return 'مجهول';
  }
}

/** Resolves an existing customer by ID or case-insensitive name, or builds a new customer record when absent. */
export function resolveOrCreateCustomer(
  customers: Customer[] | null | undefined,
  rawCustomerId: string,
  rawCustomerName: string,
): { customerId: string; customerName: string; newCustomer: Customer | null } {
  const list = Array.isArray(customers) ? customers : [];
  let effectiveCustId = rawCustomerId || '';
  let effectiveCustName = rawCustomerName || '';
  let newCustomer: Customer | null = null;

  const matchedById = effectiveCustId ? list.find((c) => c.id === effectiveCustId) : undefined;
  if (matchedById) {
    effectiveCustName = matchedById.name;
  } else if (!effectiveCustId && effectiveCustName.trim()) {
    const normalized = effectiveCustName.trim().toLowerCase();
    const matchedByName = list.find((c) => c.name?.trim().toLowerCase() === normalized);
    if (matchedByName) {
      effectiveCustId = matchedByName.id;
    } else {
      effectiveCustId = `C${Date.now()}`;
      newCustomer = { id: effectiveCustId, name: effectiveCustName.trim(), phone: '', notes: '' };
      effectiveCustName = newCustomer.name;
    }
  } else if (effectiveCustId && !effectiveCustName) {
    effectiveCustName = 'بدون اسم';
  }

  return {
    customerId: effectiveCustId,
    customerName: effectiveCustName || 'بدون اسم',
    newCustomer,
  };
}

/** Creates a new empty content block for the letter editor. */
export function createLetterBlock(type: LetterBlock['type'], id: string = Date.now().toString()): LetterBlock {
  return {
    id,
    type,
    content:
      type === 'table'
        ? { headers: ['البيان', 'الكمية', 'الملاحظات'], rows: [['', '', '']] }
        : type === 'list'
          ? ['']
          : '',
  };
}
