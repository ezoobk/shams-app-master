/** Public purchase requests (طلبات الشراء العامة): shared types, limits and labels for server and client. */

export type PurchaseRequestStatus = 'open' | 'frozen' | 'awarded' | 'closed';
export type PurchaseOfferStatus = 'new' | 'accepted' | 'rejected';

/** How many requests a company may have open or frozen at the same time. */
export const MAX_ACTIVE_REQUESTS = 10;
/** Longest a request may stay up. */
export const MAX_DEADLINE_DAYS = 90;

export const PURCHASE_REQUEST_LIMITS = {
  item: 160,
  unit: 30,
  city: 80,
  note: 1000,
  contactName: 80,
  contactPhone: 40,
  contactWhatsapp: 40,
  contactEmail: 120,
  supplierName: 80,
  supplierCompany: 120,
  supplierPhone: 40,
  offerNote: 1000,
  freezeReason: 300,
} as const;

export interface PurchaseRequestContact {
  contactName: string;
  contactPhone: string;
  contactWhatsapp: string;
  contactEmail: string;
}

export interface PurchaseRequestInput extends PurchaseRequestContact {
  item: string;
  quantity: number;
  unit: string;
  city: string;
  /** YYYY-MM-DD, Libya date. */
  deadline: string;
  note: string;
}

/** A request as its company sees it inside the system. */
export interface PurchaseRequestView extends PurchaseRequestInput {
  id: string;
  status: PurchaseRequestStatus;
  adminFrozen: boolean;
  adminFreezeReason: string;
  awardedOfferId: string | null;
  createdAt: string;
  updatedAt: string;
  offersCount: number;
  newOffersCount: number;
  /** Shown on the public page right now. */
  isPublic: boolean;
}

export interface PurchaseOfferView {
  id: string;
  requestId: string;
  supplierName: string;
  supplierCompany: string;
  supplierPhone: string;
  price: number | null;
  note: string;
  status: PurchaseOfferStatus;
  isNew: boolean;
  createdAt: string;
}

/**
 * A request on the public page. Contact sits in its own object so that, once supplier accounts
 * exist, it can be left out for visitors who are not signed in without changing anything else.
 */
export interface PublicPurchaseRequest {
  id: string;
  item: string;
  quantity: number;
  unit: string;
  city: string;
  deadline: string;
  note: string;
  createdAt: string;
  /** Company name when it shows its «عملاؤنا» card, otherwise a generic label. */
  buyerLabel: string;
  buyerSlug: string | null;
  contact: Partial<PurchaseRequestContact> | null;
}

export interface PublicOfferInput {
  supplierName: string;
  supplierCompany: string;
  supplierPhone: string;
  price: number | null;
  note: string;
  /** Hidden field; a person never fills it. */
  website?: string;
}

export interface AdminPurchaseRequestView {
  id: string;
  tenantId: string;
  tenantName: string;
  tenantSlug: string;
  item: string;
  quantity: number;
  unit: string;
  city: string;
  deadline: string;
  status: PurchaseRequestStatus;
  adminFrozen: boolean;
  adminFreezeReason: string;
  offersCount: number;
  createdAt: string;
}

export const REQUEST_STATUS_LABELS: Record<PurchaseRequestStatus, string> = {
  open: 'منشور',
  frozen: 'مجمّد',
  awarded: 'تمت الترسية',
  closed: 'منتهي',
};

export const OFFER_STATUS_LABELS: Record<PurchaseOfferStatus, string> = {
  new: 'جديد',
  accepted: 'مقبول',
  rejected: 'مرفوض',
};

/** Libya's calendar date as YYYY-MM-DD. */
export function libyaToday(now: Date = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Tripoli', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);
}

/** Whole days from `from` to `to` (both YYYY-MM-DD). */
export function daysBetween(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86_400_000);
}

/** Generic buyer label when the company keeps its name private. */
export function genericBuyerLabel(city: string, industry?: string | null): string {
  const who = industry?.trim() ? `شركة ${industry.trim()}` : 'ورشة';
  return city.trim() ? `${who} في ${city.trim()}` : who;
}

/** Text for the remaining time before the deadline. */
export function deadlineText(deadline: string, today: string = libyaToday()): string {
  const d = daysBetween(today, deadline);
  if (d < 0) return 'انتهى';
  if (d === 0) return 'ينتهي اليوم';
  if (d === 1) return 'ينتهي غداً';
  if (d <= 10) return `باقٍ ${d} أيام`;
  return `باقٍ ${d} يوماً`;
}
