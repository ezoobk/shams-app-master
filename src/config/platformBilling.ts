import { whatsappDigits } from './publicProfile';

/** Where subscribers pay the platform, entered by its owner in the admin panel. */
export interface PlatformBillingSettings {
  bankAccounts: Array<{
    id: string;
    bankName: string;
    accountName: string;
    accountNumber: string;
    iban: string;
    branch: string;
    currency: string;
    notes?: string;
  }>;
  /** Digits for wa.me (country code first), or '' when not set. */
  whatsapp: string;
}

/** WhatsApp chat that opens with the plan the company wants already written. */
export function manualPaymentWhatsappUrl(
  whatsapp: string,
  request: { companyName?: string; planName: string; cycleLabel: string; amount: number; currency: string }
): string {
  const digits = whatsappDigits(whatsapp);
  if (!digits) return '';
  const text = [
    'السلام عليكم، أريد دفع اشتراك ضُحى.',
    request.companyName ? `الشركة: ${request.companyName}` : '',
    `الباقة: ${request.planName} (${request.cycleLabel})`,
    `المبلغ: ${request.amount} ${request.currency}`,
  ]
    .filter(Boolean)
    .join('\n');
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}
