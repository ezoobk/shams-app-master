/** Labels and formatters shared by the subscription invoices and receipts lists. */

export const CYCLE_LABELS: Record<string, string> = {
  monthly: 'شهري',
  quarterly: 'ربع سنوي',
  semiannual: 'نصف سنوي',
  yearly: 'سنوي',
};

export const METHOD_LABELS: Record<string, string> = {
  bank_transfer: 'تحويل مصرفي',
  voucher: 'قسيمة تفعيل',
  tadawul: 'تداول',
  sadad: 'سداد',
  edfa3ly: 'إدفع لي',
};

export function cycleLabel(cycle: string): string {
  return CYCLE_LABELS[cycle] || cycle;
}

export function methodLabel(method: string): string {
  return METHOD_LABELS[method] || method;
}

export function formatDateAr(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? '—' : d.toLocaleDateString('ar-LY');
}
