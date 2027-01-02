import { afterEach, describe, expect, it, vi } from 'vitest';
import { manualPaymentWhatsappUrl } from '../src/config/platformBilling';
import { listPaymentProvidersCatalog, resolveConfiguredBankAccounts } from '../server/services/payments/paymentProvider';

const bankTransfer = () => listPaymentProvidersCatalog(resolveConfiguredBankAccounts()).find((p) => p.id === 'bank_transfer');

describe('platform bank accounts', () => {
  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it.each(['', '[]', '{}', 'not json'])('shows no account when the setting is %j', (value) => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.stubEnv('BILLING_BANK_ACCOUNTS_JSON', value);
    expect(resolveConfiguredBankAccounts()).toEqual([]);
    expect(bankTransfer()?.isConfigured).toBe(false);
  });

  it('offers WhatsApp with the chosen plan written, only when a number was entered', () => {
    const request = { companyName: 'ورشة', planName: 'الاحترافية', cycleLabel: 'سنوي', amount: 900, currency: 'د.ل' };
    expect(manualPaymentWhatsappUrl('', request)).toBe('');
    const url = new URL(manualPaymentWhatsappUrl('0910000000', request));
    expect(url.pathname).toBe('/218910000000');
    expect(url.searchParams.get('text')).toContain('الاحترافية (سنوي)');
  });

  it('lists only the ways to pay that work', () => {
    expect(listPaymentProvidersCatalog([]).filter((p) => p.type === 'online_gateway')).toEqual([]);
  });

  it('returns only complete configured accounts', () => {
    vi.stubEnv(
      'BILLING_BANK_ACCOUNTS_JSON',
      JSON.stringify([
        { bankName: 'مصرف', accountName: 'الشركة', accountNumber: '123' },
        { bankName: 'بلا اسم حساب', accountNumber: '456' },
        { bankName: 'بلا رقم', accountName: 'الشركة' },
      ])
    );
    expect(resolveConfiguredBankAccounts().map((a) => a.accountNumber)).toEqual(['123']);
    expect(bankTransfer()?.isConfigured).toBe(true);
  });
});
