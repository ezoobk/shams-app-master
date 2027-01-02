/** Discount limits shared by the invoice editor, quick sale and the API server. */

const EPS = 0.0005;

/** True when an amount taken off is more than the invoice's subtotal. */
export function isDiscountTooLarge(discount: unknown, subtotal: unknown): boolean {
  return (Number(discount) || 0) > (Number(subtotal) || 0) + EPS;
}

const amount = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 3 });

export function discountTooLargeMessage(discount: number, subtotal: number): string {
  return `التخفيض (${amount(discount)} د.ل) أكبر من مجموع الفاتورة (${amount(subtotal)} د.ل). أدخل تخفيضاً لا يتجاوز المجموع.`;
}
