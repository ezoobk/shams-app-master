import { describe, expect, it } from 'vitest';
import { discountTooLargeMessage, isDiscountTooLarge } from '../src/config/discounts';
import { formatInvoiceNumber, invoiceCounterKey, invoiceSeqOf } from '../src/config/invoiceNumbers';
import { cleanPhone, isLibyanMobile, isPartyPhone } from '../src/config/phoneNumbers';

describe('phone numbers', () => {
  it('requires a Libyan mobile at registration', () => {
    expect(isLibyanMobile('0912345678')).toBe(true);
    expect(isLibyanMobile('٠٩١٢٣٤٥٦٧٨')).toBe(true);
    for (const bad of ['', '0812345678', '091234567', '09123456789', '+218912345678', '09abc45678']) expect(isLibyanMobile(bad)).toBe(false);
  });

  it('takes an optional customer number of digits only', () => {
    for (const ok of ['', '0912345678', '+218 91 234 5678', '021-3334444']) expect(isPartyPhone(ok)).toBe(true);
    for (const bad of ['abc12', '123', '0912345678 / 0923456789']) expect(isPartyPhone(bad)).toBe(false);
    expect(cleanPhone('(021) 333-4444')).toBe('0213334444');
  });
});

describe('discount limit', () => {
  it('refuses more than the subtotal and allows exactly it', () => {
    expect(isDiscountTooLarge(300, 195)).toBe(true);
    expect(isDiscountTooLarge(195, 195)).toBe(false);
    expect(isDiscountTooLarge(0, 0)).toBe(false);
    expect(discountTooLargeMessage(300, 195)).toContain('195');
  });
});

describe('invoice numbers', () => {
  it('are short, yearly and separate for finals and proformas', () => {
    expect(formatInvoiceNumber(invoiceCounterKey('invF', 2026)!, 1)).toBe('INV-2026-0001');
    expect(formatInvoiceNumber(invoiceCounterKey('invP', 2026)!, 12)).toBe('INV-P-2026-0012');
    expect(invoiceCounterKey('letter', 2026)).toBeUndefined();
  });

  it('read back only from their own series', () => {
    expect(invoiceSeqOf('INV-2026-0041', 'INV-2026')).toBe(41);
    expect(invoiceSeqOf('INV-P-2026-0041', 'INV-2026')).toBe(0);
    expect(invoiceSeqOf('Ref-021-INV-F-سالم-2026', 'INV-2026')).toBe(0);
  });
});
