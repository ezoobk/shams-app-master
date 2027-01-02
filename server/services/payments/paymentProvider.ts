import type { BillingCycle } from '../../../src/config/billingCycles';

export type PaymentMethodId = 'bank_transfer' | 'voucher' | 'tadawul' | 'sadad' | 'edfa3ly';

export interface BankAccountInfo {
  id: string;
  bankName: string;
  accountName: string;
  accountNumber: string;
  iban: string;
  branch: string;
  currency: string;
  notes?: string;
}

export interface PaymentProviderInitiationInput {
  tenantId: string;
  userId: string;
  planCode: string;
  billingCycle: BillingCycle;
  amount: number;
  currency: string;
  bankAccounts: BankAccountInfo[];
}

export interface PaymentProviderInitiationResult {
  provider: PaymentMethodId;
  status: 'manual_instructions' | 'voucher_required' | 'coming_soon' | 'redirect_required';
  message: string;
  bankAccounts?: BankAccountInfo[];
  redirectUrl?: string;
  transactionRef?: string;
}

export interface PaymentProviderDescriptor {
  id: PaymentMethodId;
  nameAr: string;
  nameEn: string;
  descriptionAr: string;
  isOnlineGateway: boolean;
  isConfigured: boolean;
  statusLabelAr: string;
}

export interface PaymentProvider {
  readonly descriptor: PaymentProviderDescriptor;
  initiatePayment(input: PaymentProviderInitiationInput): Promise<PaymentProviderInitiationResult>;
}

/** Complete accounts only: an entry without an owner name, or without a number and an IBAN, is dropped. */
export function normalizeBankAccounts(raw: unknown): BankAccountInfo[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((entry): entry is Record<string, unknown> => typeof entry === 'object' && entry !== null)
    .map((entry, idx) => ({
      id: typeof entry.id === 'string' && entry.id.trim() ? entry.id.trim() : `bank_${idx + 1}`,
      bankName: String(entry.bankName || 'مصرف معتمد').trim(),
      accountName: String(entry.accountName || '').trim(),
      accountNumber: String(entry.accountNumber || '').trim(),
      iban: String(entry.iban || '').trim(),
      branch: String(entry.branch || '').trim(),
      currency: String(entry.currency || 'د.ل').trim(),
      notes: typeof entry.notes === 'string' ? entry.notes.trim() : undefined,
    }))
    .filter((b) => Boolean(b.accountName && (b.accountNumber || b.iban)));
}

/**
 * Loads the platform's own bank accounts from `BILLING_BANK_ACCOUNTS_JSON`. There are deliberately no
 * built-in defaults: subscribers must never be shown an account number the platform owner did not enter.
 */
export function resolveConfiguredBankAccounts(): BankAccountInfo[] {
  const rawJson = process.env.BILLING_BANK_ACCOUNTS_JSON?.trim();
  if (!rawJson) return [];

  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    console.error('[Billing] BILLING_BANK_ACCOUNTS_JSON is not valid JSON; bank transfer is disabled.');
    return [];
  }
  return normalizeBankAccounts(parsed);
}

export class BankTransferProvider implements PaymentProvider {
  /** Whether it is configured depends on the accounts of the moment: see listPaymentProvidersCatalog. */
  readonly descriptor: PaymentProviderDescriptor = {
    id: 'bank_transfer',
    nameAr: 'التحويل المصرفي وتطبيقات الدفع المحلية',
    nameEn: 'Libyan Bank Transfer',
    descriptionAr: 'التحويل إلى أحد حسابات الشركة المعتمدة ورفع صورة إشعار السداد للمراجعة.',
    isOnlineGateway: false,
    isConfigured: false,
    statusLabelAr: 'دفع يدوي',
  };

  async initiatePayment({ bankAccounts }: Pick<PaymentProviderInitiationInput, 'bankAccounts'>): Promise<PaymentProviderInitiationResult> {
    return {
      provider: 'bank_transfer',
      status: 'manual_instructions',
      message: bankAccounts.length > 0
        ? 'حوّل قيمة الاشتراك إلى أحد الحسابات المعتمدة ثم ارفع صورة إشعار التحويل.'
        : 'الدفع يتم بالتواصل مع إدارة المنصة، أو بقسيمة تفعيل.',
      bankAccounts,
    };
  }
}

export class VoucherProvider implements PaymentProvider {
  readonly descriptor: PaymentProviderDescriptor = {
    id: 'voucher',
    nameAr: 'كود قسيمة التفعيل (Voucher)',
    nameEn: 'Prepaid Activation Voucher',
    descriptionAr: 'تفعيل فوري للباقة باستخدام كود قسيمة مسبقة الدفع لمرة واحدة.',
    isOnlineGateway: false,
    isConfigured: true,
    statusLabelAr: 'تفعيل فوري',
  };

  async initiatePayment(): Promise<PaymentProviderInitiationResult> {
    return {
      provider: 'voucher',
      status: 'voucher_required',
      message: 'أدخل كود القسيمة ليتم تفعيل الباقة وتمديد الفترة فورياً.',
    };
  }
}

class ComingSoonOnlineGatewayProvider implements PaymentProvider {
  readonly descriptor: PaymentProviderDescriptor;

  constructor(method: 'tadawul' | 'sadad' | 'edfa3ly', nameAr: string, nameEn: string, descriptionAr: string) {
    this.descriptor = {
      id: method,
      nameAr,
      nameEn,
      descriptionAr,
      isOnlineGateway: true,
      isConfigured: false,
      statusLabelAr: 'قريباً / قيد الربط',
    };
  }

  async initiatePayment(): Promise<PaymentProviderInitiationResult> {
    return {
      provider: this.descriptor.id,
      status: 'coming_soon',
      message: `بوابة "${this.descriptor.nameAr}" قريباً / قيد الربط البرمجي. يرجى استخدام التحويل المصرفي أو كود القسيمة حالياً.`,
    };
  }
}

const PROVIDERS: Record<PaymentMethodId, PaymentProvider> = {
  bank_transfer: new BankTransferProvider(),
  voucher: new VoucherProvider(),
  tadawul: new ComingSoonOnlineGatewayProvider(
    'tadawul',
    'بوابة تداول (Tadawul)',
    'Tadawul',
    'الدفع الإلكتروني بالبطاقات المحلية عبر شبكة تداول.'
  ),
  sadad: new ComingSoonOnlineGatewayProvider(
    'sadad',
    'بوابة سداد (Sadad)',
    'Sadad',
    'الدفع الإلكتروني الفوري عبر محفظة وخدمة سداد من المدار الجديد.'
  ),
  edfa3ly: new ComingSoonOnlineGatewayProvider(
    'edfa3ly',
    'بوابة إدفع لي (Edfa3ly)',
    'Edfa3ly',
    'الدفع الإلكتروني المتكامل عبر شبكة إدفع لي.'
  ),
};

export function getPaymentProvider(method: string): PaymentProvider | null {
  if (method in PROVIDERS) {
    return PROVIDERS[method as PaymentMethodId];
  }
  return null;
}

/** Payment methods a company can use now. Online gateways stay out until their integration works. */
export function listPaymentProvidersCatalog(bankAccounts: BankAccountInfo[]): PaymentProviderDescriptor[] {
  return Object.values(PROVIDERS)
    .map((p) => p.descriptor)
    .filter((d) => !d.isOnlineGateway || d.isConfigured)
    .map((d) =>
      d.id === 'bank_transfer' && bankAccounts.length > 0 ? { ...d, isConfigured: true, statusLabelAr: 'متاح ومعتمد' } : d
    );
}
