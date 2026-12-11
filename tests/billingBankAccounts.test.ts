import { afterEach, describe, expect, it, vi } from 'vitest';
import { listPaymentProvidersCatalog, resolveConfiguredBankAccounts } from '../server/services/payments/paymentProvider';

const bankTransfer = () => listPaymentProvidersCatalog().find((p) => p.id === 'bank_transfer');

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
