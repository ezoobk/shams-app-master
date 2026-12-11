import { getPaymentReceipt, type PaymentView } from '../../api/paymentsApi';
import type { PrintData } from '../../types';

/**
 * Opens the print preview for a voucher with its invoice/account balances. Falls back to the bare
 * voucher when the receipt details cannot be loaded (offline, permission), so printing never blocks.
 */
export async function printPaymentReceipt(
  payment: PaymentView,
  setPrintData: (data: PrintData | null) => void
): Promise<void> {
  const res = await getPaymentReceipt(payment.id);
  setPrintData({ type: 'PAYMENT_VOUCHER', data: res.success && res.data ? res.data : { payment } });
}
