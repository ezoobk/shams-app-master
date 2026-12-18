import { describe, expect, it } from 'vitest';
import { firstPhoneNumber, normalizeWebsite, toShowcaseCompany, whatsappDigits } from '../src/config/publicProfile';
import { resolveStandalonePage } from '../src/views/Public/standalonePage';

describe('public profile helpers', () => {
  it('accepts only http(s) websites with a real host', () => {
    expect(normalizeWebsite('example.ly')).toBe('https://example.ly/');
    expect(normalizeWebsite('http://shop.example.com/a')).toBe('http://shop.example.com/a');
    expect(normalizeWebsite('javascript:alert(1)')).toBe('');
    expect(normalizeWebsite('localhost')).toBe('');
    expect(normalizeWebsite('  ')).toBe('');
  });

  it('turns Libyan mobile numbers into wa.me digits', () => {
    expect(whatsappDigits('091 234 5678')).toBe('218912345678');
    expect(whatsappDigits('00218912345678')).toBe('218912345678');
    expect(whatsappDigits('123')).toBe('');
  });

  it('calls the first number when several are written', () => {
    expect(firstPhoneNumber('0612245500 - 0914450066')).toBe('0612245500');
    expect(firstPhoneNumber('+218 91 234 5678')).toBe('+218912345678');
    expect(firstPhoneNumber('لا يوجد')).toBe('');
  });

  it('keeps only the fields the company filled in', () => {
    const card = toShowcaseCompany({
      slug: 'alarz', displayName: ' ورشة الأرز ', tagline: '', about: 'نبذة', industry: '', city: 'طرابلس',
      phone: '', whatsapp: '', email: '', website: 'bad url', hasLogo: false,
    });
    expect(card).toEqual({ slug: 'alarz', displayName: 'ورشة الأرز', about: 'نبذة', city: 'طرابلس', hasLogo: false });
  });

  it('opens the page from ?page=customers', () => {
    expect(resolveStandalonePage({ search: '?page=customers', hash: '' })).toEqual({ kind: 'customers' });
  });
});
