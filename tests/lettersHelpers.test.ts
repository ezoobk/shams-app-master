import { describe, expect, it } from 'vitest';
import type { Customer, Letter } from '../src/types';
import {
  buildLetterExportRows,
  createLetterBlock,
  filterAndSortLetters,
  filterLettersForExport,
  formatLetterDateDisplay,
  getLetterBlockLabel,
  resolveOrCreateCustomer,
  validateLegacyLetterForm,
  validateLetterForm,
} from '../src/views/Letters/utils/lettersHelpers';

function makeLetter(overrides: Partial<Letter> = {}): Letter {
  return {
    id: 'LTR-2026-001',
    date: '2026-05-15T10:00:00.000Z',
    to: 'شركة النور',
    customerName: 'شركة النور للمقاولات',
    subject: 'عرض سعر تصنيع كرفان',
    blocks: [],
    ...overrides,
  };
}

describe('filterAndSortLetters', () => {
  const sampleLetters: Letter[] = [
    makeLetter({
      id: 'LTR-002',
      date: '2026-05-10T08:00:00.000Z',
      customerName: 'البنيان الحديثة',
      subject: 'مخاطبة استلام',
    }),
    makeLetter({
      id: 'LTR-001',
      date: '2026-05-20T12:00:00.000Z',
      customerName: 'آفاق ليبيا',
      subject: 'عرض سعر شامل',
    }),
    makeLetter({
      id: 'LTR-003',
      date: '2026-05-01T09:00:00.000Z',
      customerName: undefined,
      to: 'مؤسسة الواحة',
      subject: 'اعتماد فني',
    }),
  ];

  it('filters case-insensitively by id, customerName/to, and subject', () => {
    expect(filterAndSortLetters(sampleLetters, 'ltr-002', { key: 'date', direction: 'desc' }).map((l) => l.id)).toEqual([
      'LTR-002',
    ]);
    expect(filterAndSortLetters(sampleLetters, 'الواحة', { key: 'date', direction: 'desc' }).map((l) => l.id)).toEqual([
      'LTR-003',
    ]);
    expect(filterAndSortLetters(sampleLetters, '  شامل ', { key: 'date', direction: 'desc' }).map((l) => l.id)).toEqual([
      'LTR-001',
    ]);
  });

  it('sorts ascending and descending across date, id, customerName, and subject', () => {
    expect(filterAndSortLetters(sampleLetters, '', { key: 'date', direction: 'desc' }).map((l) => l.id)).toEqual([
      'LTR-001',
      'LTR-002',
      'LTR-003',
    ]);
    expect(filterAndSortLetters(sampleLetters, '', { key: 'date', direction: 'asc' }).map((l) => l.id)).toEqual([
      'LTR-003',
      'LTR-002',
      'LTR-001',
    ]);
    expect(filterAndSortLetters(sampleLetters, '', { key: 'id', direction: 'asc' }).map((l) => l.id)).toEqual([
      'LTR-001',
      'LTR-002',
      'LTR-003',
    ]);
    expect(filterAndSortLetters(sampleLetters, '', { key: 'id', direction: 'desc' }).map((l) => l.id)).toEqual([
      'LTR-003',
      'LTR-002',
      'LTR-001',
    ]);
    expect(
      filterAndSortLetters(sampleLetters, '', { key: 'customerName', direction: 'asc' }).map((l) => l.id),
    ).toEqual(['LTR-001', 'LTR-002', 'LTR-003']);
    expect(
      filterAndSortLetters(sampleLetters, '', { key: 'subject', direction: 'desc' }).map((l) => l.id),
    ).toEqual(['LTR-002', 'LTR-001', 'LTR-003']);
  });

  it('handles empty arrays and null/undefined/missing/invalid letter fields safely', () => {
    expect(filterAndSortLetters([], 'test', { key: 'date', direction: 'desc' })).toEqual([]);
    expect(filterAndSortLetters(null, 'test', { key: 'date', direction: 'desc' })).toEqual([]);
    expect(filterAndSortLetters(undefined, '', { key: 'id', direction: 'asc' })).toEqual([]);

    const malformed = [
      null as unknown as Letter,
      undefined as unknown as Letter,
      {
        id: undefined as unknown as string,
        date: 'not-a-valid-date',
        to: undefined as unknown as string,
        customerName: undefined,
        subject: null as unknown as string,
        blocks: [],
      },
      makeLetter({ id: 'LTR-VALID', date: '2026-06-01T00:00:00.000Z' }),
    ];

    const sortedDesc = filterAndSortLetters(malformed, '', { key: 'date', direction: 'desc' });
    expect(sortedDesc).toHaveLength(2);
    expect(sortedDesc[0].id).toBe('LTR-VALID');

    const sortedCustomerAsc = filterAndSortLetters(malformed, '', { key: 'customerName', direction: 'asc' });
    expect(sortedCustomerAsc).toHaveLength(2);

    const searchResult = filterAndSortLetters(malformed, 'LTR-VALID', { key: 'subject', direction: 'asc' });
    expect(searchResult.map((l) => l.id)).toEqual(['LTR-VALID']);
  });
});

describe('filterLettersForExport and buildLetterExportRows', () => {
  const letters = [
    makeLetter({ id: 'L1', date: '2026-05-01T10:00:00.000Z', customerName: 'عميل أ', subject: 'موضوع 1' }),
    makeLetter({ id: 'L2', date: '2026-05-15T18:00:00.000Z', customerName: undefined, to: 'عميل ب', subject: 'موضوع 2' }),
    makeLetter({ id: 'L3', date: 'bad-date', customerName: '', to: '', subject: '' }),
  ];

  it('filters within date range inclusively and handles invalid/empty inputs safely', () => {
    expect(filterLettersForExport(null, { dateFrom: '', dateTo: '' })).toEqual([]);
    expect(filterLettersForExport(letters, { dateFrom: '2026-05-10', dateTo: '2026-05-15' }).map((l) => l.id)).toEqual([
      'L2',
    ]);
    expect(filterLettersForExport(letters, { dateFrom: '', dateTo: '' })).toHaveLength(3);
  });

  it('builds structured RTL export matrix safely even with missing dates or customer names', () => {
    const matrix = buildLetterExportRows(letters);
    expect(matrix.headers).toEqual(['الرقم الإشاري', 'التاريخ', 'إلى (الجهة)', 'الموضوع']);
    expect(matrix.rows).toHaveLength(3);
    expect(matrix.rows[0][0]).toBe('L1');
    expect(matrix.rows[1][2]).toBe('عميل ب');
    expect(matrix.rows[2]).toEqual(['L3', '', '', '']);
    expect(buildLetterExportRows(undefined).rows).toEqual([]);
  });
});

describe('validation and formatting helpers', () => {
  it('validates regular and legacy letter forms', () => {
    expect(validateLetterForm({ subject: '', customerId: 'C1', customerName: 'أحمد' })).toBeTruthy();
    expect(validateLetterForm({ subject: 'عرض', customerId: '', customerName: '' })).toBeTruthy();
    expect(validateLetterForm({ subject: 'عرض', customerId: 'C1', customerName: '' })).toBeNull();

    expect(
      validateLegacyLetterForm({ id: '', date: '2026-05-01', customerName: 'أ', subject: 'س' }, false),
    ).toBeTruthy();
    expect(
      validateLegacyLetterForm({ id: '', date: '2026-05-01', customerName: 'أ', subject: 'س' }, true),
    ).toBeNull();
  });

  it('formats dates, labels, and blocks safely', () => {
    expect(formatLetterDateDisplay(null)).toBe('—');
    expect(formatLetterDateDisplay('invalid')).toBe('—');
    expect(formatLetterDateDisplay('2026-05-15T10:00:00.000Z')).not.toBe('—');

    expect(getLetterBlockLabel('table')).toBe('جدول بيانات');
    expect(getLetterBlockLabel('unknown')).toBe('مجهول');

    const tableBlock = createLetterBlock('table', 'b1');
    expect(tableBlock).toEqual({
      id: 'b1',
      type: 'table',
      content: { headers: ['البيان', 'الكمية', 'الملاحظات'], rows: [['', '', '']] },
    });
  });

  it('resolves existing customers by id or trimmed name and builds new ones safely', () => {
    const customers: Customer[] = [{ id: 'C-1', name: 'شركة النور', phone: '', notes: '' }];

    expect(resolveOrCreateCustomer(customers, 'C-1', '')).toEqual({
      customerId: 'C-1',
      customerName: 'شركة النور',
      newCustomer: null,
    });
    expect(resolveOrCreateCustomer(customers, '', ' شركة النور ')).toEqual({
      customerId: 'C-1',
      customerName: ' شركة النور ',
      newCustomer: null,
    });

    const created = resolveOrCreateCustomer(null, '', 'عميل جديد');
    expect(created.customerId).toMatch(/^C\d+$/);
    expect(created.customerName).toBe('عميل جديد');
    expect(created.newCustomer?.name).toBe('عميل جديد');
  });
});
