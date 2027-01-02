import { discountTooLargeMessage, isDiscountTooLarge } from './discounts';
import type { DimensionRow } from './linePricing';
import { isPartyPhone, PARTY_PHONE_ERROR } from './phoneNumbers';

/**
 * Quick sale (البيع السريع) shared by the web client and the API server: layout and settings types, their
 * defaults, which layout a cashier gets, sale totals, and the rules a sale must pass. The server applies
 * the same rules again on `POST /api/pos/sales`, so a client can never sell outside them.
 * Design: docs/design/quick-sale-pos.md
 */

export const POS_PAYMENT_METHODS = ['cash', 'bank_transfer', 'card', 'cheque', 'other'] as const;
export type PosPaymentMethod = (typeof POS_PAYMENT_METHODS)[number];

export const POS_PAYMENT_METHOD_LABELS: Record<PosPaymentMethod, string> = {
  cash: 'نقدي',
  bank_transfer: 'تحويل',
  card: 'بطاقة',
  cheque: 'صك',
  other: 'أخرى',
};

/** Invoice `source` of quick sales. */
export const POS_INVOICE_SOURCE = 'pos';
/** Customer name of a sale to no registered customer. */
export const POS_CASH_CUSTOMER_NAME = 'عميل نقدي';

export interface PosSettings {
  /** Side of the cart, in reading order: 'end' puts it on the left in Arabic. */
  cartSide: 'start' | 'end';
  /** Payment under the cart, or in a dialog opened by "إتمام البيع". */
  paymentPlacement: 'panel' | 'dialog';
  buttonSize: 'sm' | 'md' | 'lg';
  /** Buttons per row on a wide screen. */
  columns: number;
  paymentMethods: PosPaymentMethod[];
  defaultPaymentMethod: PosPaymentMethod;
  /** Largest invoice discount, as a percent of the subtotal, without the `pos.discount` permission. */
  maxDiscountPercent: number;
  /** Lets a registered customer pay part or nothing now (with the `pos.credit` permission). */
  allowCredit: boolean;
  /** A sale whose total is above this needs a registered customer (null: never). */
  requireCustomerAbove: number | null;
  receiptPrint: 'ask' | 'auto' | 'off';
  receiptFormat: 'thermal_80mm' | 'a4';
  receiptFooter: string;
  afterSale: 'new' | 'stay';
}

const DEFAULTS: PosSettings = {
  cartSide: 'end',
  paymentPlacement: 'panel',
  buttonSize: 'md',
  columns: 4,
  paymentMethods: ['cash', 'bank_transfer', 'card'],
  defaultPaymentMethod: 'cash',
  maxDiscountPercent: 0,
  allowCredit: true,
  requireCustomerAbove: null,
  receiptPrint: 'ask',
  receiptFormat: 'thermal_80mm',
  receiptFooter: '',
  afterSale: 'new',
};

export const DEFAULT_POS_SETTINGS: Readonly<PosSettings> = Object.freeze(DEFAULTS);

const pick = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  typeof value === 'string' && (allowed as readonly string[]).includes(value) ? (value as T) : fallback;

const clamp = (value: unknown, min: number, max: number, fallback: number): number => {
  const n = Number(value);
  return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : fallback;
};

/** Reads stored settings, keeping only known values and filling the rest with the defaults. */
export function normalizePosSettings(raw: unknown): PosSettings {
  const r = raw && typeof raw === 'object' ? (raw as Partial<Record<keyof PosSettings, unknown>>) : {};
  const d = DEFAULT_POS_SETTINGS;
  const methods = Array.isArray(r.paymentMethods)
    ? POS_PAYMENT_METHODS.filter((m) => (r.paymentMethods as unknown[]).includes(m))
    : [...d.paymentMethods];
  const paymentMethods = methods.length > 0 ? methods : [...d.paymentMethods];
  const defaultPaymentMethod = pick(r.defaultPaymentMethod, paymentMethods, paymentMethods[0]);
  const above = r.requireCustomerAbove;
  return {
    cartSide: pick(r.cartSide, ['start', 'end'] as const, d.cartSide),
    paymentPlacement: pick(r.paymentPlacement, ['panel', 'dialog'] as const, d.paymentPlacement),
    buttonSize: pick(r.buttonSize, ['sm', 'md', 'lg'] as const, d.buttonSize),
    columns: Math.round(clamp(r.columns, 2, 8, d.columns)),
    paymentMethods,
    defaultPaymentMethod,
    maxDiscountPercent: clamp(r.maxDiscountPercent, 0, 100, d.maxDiscountPercent),
    allowCredit: typeof r.allowCredit === 'boolean' ? r.allowCredit : d.allowCredit,
    requireCustomerAbove:
      above === null || above === undefined || above === '' || !Number.isFinite(Number(above)) || Number(above) <= 0
        ? null
        : Number(above),
    receiptPrint: pick(r.receiptPrint, ['ask', 'auto', 'off'] as const, d.receiptPrint),
    receiptFormat: pick(r.receiptFormat, ['thermal_80mm', 'a4'] as const, d.receiptFormat),
    receiptFooter: typeof r.receiptFooter === 'string' ? r.receiptFooter.slice(0, 300) : d.receiptFooter,
    afterSale: pick(r.afterSale, ['new', 'stay'] as const, d.afterSale),
  };
}

/** What a button sells: a material (optionally at a price tier), a ready product, a fixed item, or a blank line. */
export type PosButtonKind = 'material' | 'product' | 'fixed' | 'custom';

export interface PosButton {
  id: string;
  kind: PosButtonKind;
  /** Material id for 'material'; unused otherwise. */
  refId?: string | null;
  /** Price tier name for a material with tiers. */
  tier?: string | null;
  label: string;
  color?: string | null;
  /** Price of a 'fixed' item. */
  price?: number | null;
  /** Unit of a 'fixed' item. */
  unit?: string | null;
  showPrice?: boolean;
}

export interface PosPage {
  id: string;
  name: string;
  /** In display order. */
  buttons: PosButton[];
}

export interface PosLayout {
  id: string;
  name: string;
  pages: PosPage[];
  settings: Partial<PosSettings>;
  isDefault?: boolean;
  assignedUserIds?: string[];
  orderIndex?: number;
}

/** The layout a user sells with: one assigned to them, else the default, else the first. */
export function resolvePosLayoutForUser<T extends Pick<PosLayout, 'id' | 'isDefault' | 'assignedUserIds' | 'orderIndex'>>(
  layouts: ReadonlyArray<T>,
  userId: string | null | undefined
): T | null {
  const ordered = [...layouts].sort((a, b) => (Number(a.orderIndex) || 0) - (Number(b.orderIndex) || 0));
  const uid = userId ? String(userId) : '';
  return (
    (uid && ordered.find((l) => (l.assignedUserIds || []).map(String).includes(uid))) ||
    ordered.find((l) => l.isDefault) ||
    ordered[0] ||
    null
  );
}

export type PosLineKind = 'material' | 'product' | 'custom';

/** One cart line as the client sends it. */
export interface PosSaleLine {
  kind: PosLineKind;
  materialId?: string | null;
  priceTier?: string | null;
  serialNumber?: string | null;
  desc: string;
  unit?: string | null;
  unitCode?: string | null;
  qty: number;
  unitPrice: number;
  notes?: string | null;
  dimensions?: DimensionRow[] | null;
}

export interface PosSalePayment {
  method: PosPaymentMethod;
  amount: number;
  reference?: string | null;
}

export interface PosSaleCustomer {
  /** A registered customer; empty for a cash sale. */
  id?: string | null;
  /** Shown on a cash sale's receipt only (no customer record is made). */
  name?: string | null;
  phone?: string | null;
}

export interface PosSaleInput {
  /** Generated by the browser for each sale; a repeat returns the first invoice. */
  clientSaleId: string;
  customer: PosSaleCustomer;
  lines: PosSaleLine[];
  discountType: 'percent' | 'fixed';
  discountValue: number;
  payments: PosSalePayment[];
  notes?: string | null;
}

const round3 = (n: number) => Math.round(n * 1000) / 1000;
const EPS = 0.0005;

export interface PosTotals {
  subtotal: number;
  discount: number;
  netTotal: number;
  /** Discount as a percent of the subtotal. */
  discountPercent: number;
}

/** Same arithmetic as the invoice editor (`calculateInvoiceTotals`): unit prices and totals rounded to 3 places, discount capped. */
export function computePosTotals(
  lines: ReadonlyArray<Pick<PosSaleLine, 'qty' | 'unitPrice'>>,
  discountType: 'percent' | 'fixed',
  discountValue: number
): PosTotals {
  const subtotal = round3(lines.reduce((sum, l) => sum + round3(Number(l.unitPrice) || 0) * (Number(l.qty) || 0), 0));
  const raw = discountType === 'percent' ? (subtotal * (Number(discountValue) || 0)) / 100 : Number(discountValue) || 0;
  const discount = round3(Math.min(subtotal, Math.max(0, raw)));
  const netTotal = round3(Math.max(0, subtotal - discount));
  return { subtotal, discount, netTotal, discountPercent: subtotal > 0 ? (discount / subtotal) * 100 : 0 };
}

/** What the customer handed against the invoice, before the sale is saved. */
export interface PosSettlement {
  /** The payments to record: the payment rows, with the cash part set to the amount received when typed. */
  payments: PosSalePayment[];
  handed: number;
  /** `handed` minus the net total: above zero an excess, below zero a shortfall. */
  diff: number;
  /** Of an excess, the part that came from cash received and could be handed back as change instead. */
  changeBack: number;
}

/** `received` is the cash amount typed by the cashier, or null when left empty. */
export function settlePosPayment(
  payments: ReadonlyArray<PosSalePayment>,
  netTotal: number,
  received: number | null
): PosSettlement {
  const cashRows = payments.filter((p) => p.method === 'cash');
  const cashPaid = round3(cashRows.reduce((s, p) => s + Number(p.amount), 0));
  let next: PosSalePayment[] = payments.map((p) => ({ ...p, amount: round3(Number(p.amount)) }));
  let changeBack = 0;
  if (received !== null && Number.isFinite(received) && cashRows.length > 0) {
    let placed = false;
    next = next.map((p) => {
      if (p.method !== 'cash') return p;
      const amount = placed ? 0 : round3(Math.max(0, received));
      placed = true;
      return { ...p, amount };
    });
    changeBack = round3(Math.max(0, received - cashPaid));
  }
  next = next.filter((p) => p.amount > EPS);
  const handed = round3(next.reduce((s, p) => s + p.amount, 0));
  const diff = round3(handed - netTotal);
  return { payments: next, handed, diff, changeBack: diff > EPS ? Math.min(changeBack, diff) : 0 };
}

/** Today's quick sales (`GET /api/pos/summary`), for matching the till at the end of the day. */
export interface PosDaySummary {
  date: string;
  count: number;
  netTotal: number;
  /** Receipts recorded with the sales. */
  paid: number;
  /** Left unpaid on registered customers' accounts. */
  onAccount: number;
  byMethod: Array<{ method: PosPaymentMethod; amount: number }>;
  byCashier: Array<{ name: string; count: number; netTotal: number }>;
  /** The day's sales still in the register, newest first (for a return from the till). */
  sales: Array<{
    id: string;
    time: string;
    customerName: string;
    customerId: string | null;
    netTotal: number;
    paid: number;
    /** Serial-numbered products sold, for the return confirmation. */
    products: Array<{ desc: string; serialNumber: string }>;
  }>;
  /** Quick sales returned today (whatever day they were sold) and the cash paid back for them. */
  returns: { count: number; netTotal: number; refunded: number };
}

export interface PosSalePermissions {
  editPrice: boolean;
  discount: boolean;
  credit: boolean;
}

export interface PosRuleViolation {
  code: string;
  message: string;
}

/**
 * Checks a sale against the layout settings and the cashier's permissions. `catalogPrices[i]` is the
 * price line i would have without editing (null for a blank line, whose price the cashier sets).
 */
export function checkPosSaleRules(params: {
  input: Pick<PosSaleInput, 'lines' | 'payments' | 'customer' | 'discountType' | 'discountValue'>;
  totals: PosTotals;
  settings: PosSettings;
  can: PosSalePermissions;
  catalogPrices: ReadonlyArray<number | null>;
}): PosRuleViolation | null {
  const { input, totals, settings, can, catalogPrices } = params;
  if (input.lines.length === 0) return { code: 'EMPTY_SALE', message: 'السلة فارغة.' };
  for (const [i, line] of input.lines.entries()) {
    if (!(Number(line.qty) > 0)) return { code: 'INVALID_QTY', message: `كمية البند «${line.desc}» يجب أن تكون أكبر من صفر.` };
    if (!(Number(line.unitPrice) >= 0)) return { code: 'INVALID_PRICE', message: `سعر البند «${line.desc}» غير صالح.` };
    if (line.kind === 'product' && Number(line.qty) !== 1) {
      return { code: 'INVALID_QTY', message: `المنتج «${line.desc}» برقم تسلسلي، فكميته 1.` };
    }
    const catalog = catalogPrices[i];
    if (catalog !== null && catalog !== undefined && Math.abs(Number(line.unitPrice) - catalog) > EPS && !can.editPrice) {
      return { code: 'PRICE_EDIT_DENIED', message: `لا تملك صلاحية تعديل سعر «${line.desc}».` };
    }
  }
  const typedDiscount =
    input.discountType === 'percent' ? (totals.subtotal * Number(input.discountValue)) / 100 : Number(input.discountValue);
  if (isDiscountTooLarge(typedDiscount, totals.subtotal)) {
    return { code: 'DISCOUNT_TOO_LARGE', message: discountTooLargeMessage(typedDiscount, totals.subtotal) };
  }
  if (!input.customer.id && !isPartyPhone(input.customer.phone)) return { code: 'INVALID_PHONE', message: PARTY_PHONE_ERROR };
  if (totals.discount > EPS && !can.discount && totals.discountPercent > settings.maxDiscountPercent + 1e-9) {
    return {
      code: 'DISCOUNT_DENIED',
      message:
        settings.maxDiscountPercent > 0
          ? `الخصم يتجاوز الحد المسموح (${settings.maxDiscountPercent}%).`
          : 'لا تملك صلاحية منح خصم.',
    };
  }
  const isCash = !input.customer.id;
  if (isCash && settings.requireCustomerAbove !== null && totals.netTotal > settings.requireCustomerAbove + EPS) {
    return {
      code: 'CUSTOMER_REQUIRED',
      message: `البيع بأكثر من ${settings.requireCustomerAbove} يتطلب اختيار عميل مسجّل.`,
    };
  }
  for (const p of input.payments) {
    if (!settings.paymentMethods.includes(p.method)) {
      return { code: 'METHOD_NOT_ALLOWED', message: `طريقة الدفع «${POS_PAYMENT_METHOD_LABELS[p.method] ?? p.method}» غير مفعّلة.` };
    }
    if (!(Number(p.amount) > 0)) return { code: 'INVALID_PAYMENT', message: 'مبلغ الدفعة يجب أن يكون أكبر من صفر.' };
  }
  const paid = round3(input.payments.reduce((s, p) => s + Number(p.amount), 0));
  // A cash customer has no account to keep an excess or a shortfall on, so the amount must match exactly.
  // A registered customer's excess becomes credit on their account (the screen asks first).
  if (isCash && paid > totals.netTotal + EPS) {
    return {
      code: 'OVERPAID',
      message: `لا يُستلم من الزبون النقدي أكثر من قيمة الفاتورة (${totals.netTotal.toFixed(3)}). لتسجيل الزيادة رصيداً اختر عميلاً مسجّلاً.`,
    };
  }
  if (paid < totals.netTotal - EPS) {
    if (isCash) {
      return {
        code: 'CASH_MUST_PAY_IN_FULL',
        message: `الزبون النقدي يدفع قيمة الفاتورة كاملة (${totals.netTotal.toFixed(3)}).`,
      };
    }
    if (!settings.allowCredit || !can.credit) {
      return { code: 'CREDIT_DENIED', message: 'البيع على الحساب غير مسموح؛ يجب دفع كامل المبلغ.' };
    }
  }
  return null;
}
