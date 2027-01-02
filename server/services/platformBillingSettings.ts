import { txQuery } from '../db/tenantContext';
import type { PlatformBillingSettings } from '../../src/config/platformBilling';
import { normalizeBankAccounts, resolveConfiguredBankAccounts } from './payments/paymentProvider';
import { recordSuperAdminAuditInTx } from './superAdminAuditService';

interface SettingsRow {
  bank_accounts: unknown;
  whatsapp: string;
}

const toSettings = (row: SettingsRow | undefined): PlatformBillingSettings => ({
  bankAccounts: normalizeBankAccounts(row?.bank_accounts),
  whatsapp: row?.whatsapp ?? '',
});

/** What the owner typed in the admin panel, without the environment fallback. */
export async function getPlatformBillingSettingsInTx(): Promise<PlatformBillingSettings> {
  const res = await txQuery<SettingsRow>('SELECT bank_accounts, whatsapp FROM public.platform_billing_settings WHERE id');
  return toSettings(res.rows[0]);
}

/** What subscribers see: accounts from the admin panel, or from `BILLING_BANK_ACCOUNTS_JSON` when it has none. */
export async function getSubscriberPaymentInfoInTx(): Promise<PlatformBillingSettings> {
  const settings = await getPlatformBillingSettingsInTx();
  return settings.bankAccounts.length > 0 ? settings : { ...settings, bankAccounts: resolveConfiguredBankAccounts() };
}

export async function savePlatformBillingSettingsInTx(opts: {
  input: PlatformBillingSettings;
  actorUserId: string;
  actorUsername: string;
}): Promise<PlatformBillingSettings> {
  const res = await txQuery<SettingsRow>(
    `UPDATE public.platform_billing_settings
     SET bank_accounts = $1::jsonb, whatsapp = $2, updated_by = $3, updated_at = NOW()
     WHERE id
     RETURNING bank_accounts, whatsapp`,
    [JSON.stringify(opts.input.bankAccounts), opts.input.whatsapp, opts.actorUsername]
  );
  if (!res.rows[0]) throw new Error('[Billing] platform_billing_settings row is missing (migration 056).');
  const saved = toSettings(res.rows[0]);
  await recordSuperAdminAuditInTx({
    actorUserId: opts.actorUserId,
    actorUsername: opts.actorUsername,
    actionType: 'BILLING_SETTINGS_SAVED',
    reason: 'تعديل حسابات الدفع ورقم التواصل',
    details: {
      accounts: saved.bankAccounts.map((a) => ({ bankName: a.bankName, endsWith: (a.accountNumber || a.iban).slice(-4) })),
      whatsapp: saved.whatsapp,
    },
  });
  return saved;
}
