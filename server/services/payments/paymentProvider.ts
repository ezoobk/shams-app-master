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

const DEFAULT_BANK_ACCOUNTS: BankAccountInfo[] = [
  {
    id: 'jumhouria',
    bankName: 'مصرف الجمهورية',
    accountName: 'شركة شمس للأنظمة والتقنية',
    accountNumber: '010-24501190-001',
    iban: 'LY14002010000102450119001',
    branch: 'فرع طرابلس الرئيسي',
    currency: 'د.ل',
    notes: 'يرجى كتابة اسم الشركة في وصف الحوالة المصرفية.',
  },
  {
    id: 'ncb',
    bankName: 'المصرف التجاري الوطني',
    accountName: 'شركة شمس للأنظمة والتقنية',
    accountNumber: '004-88219301-012',
    iban: 'LY82003004000088219301012',
    branch: 'فرع بن عاشور - طرابلس',
    currency: 'د.ل',
    notes: 'التحويل المباشر أو عبر خدمة موبايل التجاري.',
  },
  {
    id: 'nouran',
    bankName: 'مصرف النوران',
    accountName: 'شركة شمس للأنظمة والتقنية',
    accountNumber: '101-00948120-001',
    iban: 'LY55020101000009481200001',
    branch: 'الفرع الرئيسي - طرابلس',
    currency: 'د.ل',
    notes: 'يدعم التحويل الفوري وتطبيق مصرف النوران.',
  },
];

/**
 * Loads configured Libyan bank accounts from `BILLING_BANK_ACCOUNTS_JSON` with safe local defaults.
 */
export function resolveConfiguredBankAccounts(): BankAccountInfo[] {
  const rawJson = process.env.BILLING_BANK_ACCOUNTS_JSON?.trim();
  if (!rawJson) return DEFAULT_BANK_ACCOUNTS;

  const parsed: unknown = JSON.parse(rawJson);
  if (!Array.isArray(parsed) || parsed.length === 0) {
    return DEFAULT_BANK_ACCOUNTS;
  }

  return parsed
    .filter((entry): entry is Record<string, unknown> => typeof entry === 'object' && entry !== null)
    .map((entry, idx) => ({
      id: typeof entry.id === 'string' && entry.id.trim() ? entry.id.trim() : `bank_${idx + 1}`,
      bankName: String(entry.bankName || 'مصرف معتمد').trim(),
      accountName: String(entry.accountName || 'شركة شمس للأنظمة والتقنية').trim(),
      accountNumber: String(entry.accountNumber || '').trim(),
      iban: String(entry.iban || '').trim(),
      branch: String(entry.branch || '').trim(),
      currency: String(entry.currency || 'د.ل').trim(),
      notes: typeof entry.notes === 'string' ? entry.notes.trim() : undefined,
    }))
    .filter((b) => Boolean(b.bankName && (b.accountNumber || b.iban)));
}

export class BankTransferProvider implements PaymentProvider {
  readonly descriptor: PaymentProviderDescriptor = {
    id: 'bank_transfer',
    nameAr: 'التحويل المصرفي وتطبيقات الدفع المحلية',
    nameEn: 'Libyan Bank Transfer',
    descriptionAr: 'التحويل إلى أحد حسابات الشركة المعتمدة ورفع صورة إشعار السداد للمراجعة.',
    isOnlineGateway: false,
    isConfigured: true,
    statusLabelAr: 'متاح ومعتمد',
  };

  async initiatePayment(): Promise<PaymentProviderInitiationResult> {
    return {
      provider: 'bank_transfer',
      status: 'manual_instructions',
      message: 'حوّل قيمة الاشتراك إلى أحد الحسابات المعتمدة ثم ارفع صورة إشعار التحويل.',
      bankAccounts: resolveConfiguredBankAccounts(),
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

export function listPaymentProvidersCatalog(): PaymentProviderDescriptor[] {
  return Object.values(PROVIDERS).map((p) => p.descriptor);
}
