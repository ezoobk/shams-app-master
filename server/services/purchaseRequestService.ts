import { createHash } from 'crypto';
import { getPool } from '../db/pool';
import { isValidUuid, txQuery } from '../db/tenantContext';
import { recordSuperAdminAuditInTx } from './superAdminAuditService';
import {
  MAX_ACTIVE_REQUESTS,
  MAX_DEADLINE_DAYS,
  daysBetween,
  genericBuyerLabel,
  libyaToday,
  type AdminPurchaseRequestView,
  type PublicOfferInput,
  type PublicPurchaseRequest,
  type PurchaseOfferStatus,
  type PurchaseOfferView,
  type PurchaseRequestInput,
  type PurchaseRequestStatus,
  type PurchaseRequestView,
} from '../../src/config/purchaseRequests';

export class PurchaseRequestError extends Error {
  readonly statusCode: number;
  readonly code: string;
  constructor(statusCode: number, code: string, message: string) {
    super(message);
    this.name = 'PurchaseRequestError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

const notFound = () => new PurchaseRequestError(404, 'REQUEST_NOT_FOUND', 'طلب الشراء غير موجود.');

interface RequestRow {
  id: string;
  item: string;
  quantity: string;
  unit: string;
  city: string;
  deadline: string;
  note: string;
  contact_name: string;
  contact_phone: string;
  contact_whatsapp: string;
  contact_email: string;
  status: PurchaseRequestStatus;
  admin_frozen: boolean;
  admin_freeze_reason: string;
  awarded_offer_id: string | null;
  created_at: Date;
  updated_at: Date;
  offers_count: string;
  new_offers_count: string;
}

const REQUEST_COLUMNS = `r.id, r.item, r.quantity::text AS quantity, r.unit, r.city, to_char(r.deadline, 'YYYY-MM-DD') AS deadline,
  r.note, r.contact_name, r.contact_phone, r.contact_whatsapp, r.contact_email, r.status, r.admin_frozen,
  r.admin_freeze_reason, r.awarded_offer_id, r.created_at, r.updated_at,
  (SELECT COUNT(*) FROM public.public_purchase_offers o WHERE o.request_id = r.id)::text AS offers_count,
  (SELECT COUNT(*) FROM public.public_purchase_offers o WHERE o.request_id = r.id AND o.seen_at IS NULL)::text AS new_offers_count`;

function mapRequest(r: RequestRow, today: string): PurchaseRequestView {
  return {
    id: r.id,
    item: r.item,
    quantity: Number(r.quantity),
    unit: r.unit,
    city: r.city,
    deadline: r.deadline,
    note: r.note,
    contactName: r.contact_name,
    contactPhone: r.contact_phone,
    contactWhatsapp: r.contact_whatsapp,
    contactEmail: r.contact_email,
    status: r.status,
    adminFrozen: r.admin_frozen,
    adminFreezeReason: r.admin_frozen ? r.admin_freeze_reason : '',
    awardedOfferId: r.awarded_offer_id,
    createdAt: r.created_at.toISOString(),
    updatedAt: r.updated_at.toISOString(),
    offersCount: Number(r.offers_count),
    newOffersCount: Number(r.new_offers_count),
    isPublic: r.status === 'open' && !r.admin_frozen && r.deadline >= today,
  };
}

/** Closes the company's open requests whose deadline passed (they leave the public page anyway). */
async function closeExpiredInTx(tenantId: string): Promise<void> {
  await txQuery(
    `UPDATE public.public_purchase_requests SET status = 'closed', closed_at = NOW(), updated_at = NOW()
     WHERE tenant_id = $1 AND status IN ('open', 'frozen') AND deadline < public.ppr_today()`,
    [tenantId]
  );
}

function checkDeadline(deadline: string, today: string): void {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(deadline) || Number.isNaN(Date.parse(`${deadline}T00:00:00Z`))) {
    throw new PurchaseRequestError(400, 'INVALID_DEADLINE', 'آخر موعد غير صحيح.');
  }
  const days = daysBetween(today, deadline);
  if (days < 0) throw new PurchaseRequestError(400, 'DEADLINE_PASSED', 'آخر موعد يجب أن يكون اليوم أو بعده.');
  if (days > MAX_DEADLINE_DAYS) {
    throw new PurchaseRequestError(400, 'DEADLINE_TOO_FAR', `آخر موعد لا يتجاوز ${MAX_DEADLINE_DAYS} يوماً من اليوم.`);
  }
}

function checkContact(input: PurchaseRequestInput): void {
  if (!input.contactPhone.trim() && !input.contactWhatsapp.trim() && !input.contactEmail.trim()) {
    throw new PurchaseRequestError(400, 'CONTACT_REQUIRED', 'أضف وسيلة تواصل واحدة على الأقل (هاتف أو واتساب أو بريد).');
  }
}

async function countActiveInTx(tenantId: string, exceptId?: string): Promise<number> {
  const res = await txQuery<{ n: string }>(
    `SELECT COUNT(*)::text AS n FROM public.public_purchase_requests
     WHERE tenant_id = $1 AND status IN ('open', 'frozen') AND ($2::uuid IS NULL OR id <> $2::uuid)`,
    [tenantId, exceptId ?? null]
  );
  return Number(res.rows[0]?.n ?? 0);
}

export async function listOwnRequestsInTx(tenantId: string): Promise<PurchaseRequestView[]> {
  await closeExpiredInTx(tenantId);
  const today = libyaToday();
  const res = await txQuery<RequestRow>(
    `SELECT ${REQUEST_COLUMNS} FROM public.public_purchase_requests r WHERE r.tenant_id = $1 ORDER BY r.created_at DESC LIMIT 500`,
    [tenantId]
  );
  return res.rows.map((r) => mapRequest(r, today));
}

async function getOwnRequestInTx(tenantId: string, id: string, lock = false): Promise<PurchaseRequestView> {
  if (!isValidUuid(id)) throw notFound();
  const res = await txQuery<RequestRow>(
    `SELECT ${REQUEST_COLUMNS} FROM public.public_purchase_requests r WHERE r.tenant_id = $1 AND r.id = $2${lock ? ' FOR UPDATE OF r' : ''}`,
    [tenantId, id]
  );
  if (!res.rows[0]) throw notFound();
  return mapRequest(res.rows[0], libyaToday());
}

export async function createRequestInTx(tenantId: string, createdBy: string, input: PurchaseRequestInput): Promise<PurchaseRequestView> {
  checkDeadline(input.deadline, libyaToday());
  checkContact(input);
  await closeExpiredInTx(tenantId);
  // One company's creates run one at a time so the open-requests limit holds.
  await txQuery('SELECT pg_advisory_xact_lock(hashtext($1))', [`ppr:${tenantId}`]);
  if ((await countActiveInTx(tenantId)) >= MAX_ACTIVE_REQUESTS) {
    throw new PurchaseRequestError(409, 'ACTIVE_LIMIT_REACHED', `لا يمكن أن يكون لديك أكثر من ${MAX_ACTIVE_REQUESTS} طلبات منشورة أو مجمّدة معاً. أغلق أو احذف طلباً قديماً.`);
  }
  const res = await txQuery<{ id: string }>(
    `INSERT INTO public.public_purchase_requests
       (tenant_id, item, quantity, unit, city, deadline, note, contact_name, contact_phone, contact_whatsapp, contact_email, created_by)
     VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12) RETURNING id`,
    [
      tenantId, input.item, input.quantity, input.unit, input.city, input.deadline, input.note,
      input.contactName, input.contactPhone, input.contactWhatsapp, input.contactEmail, createdBy,
    ]
  );
  return getOwnRequestInTx(tenantId, res.rows[0].id);
}

/**
 * Edits a request. `publish`: true reshows it (open), false hides it (frozen), undefined keeps the state.
 * An awarded request can't change. A request the platform froze can be edited but stays hidden.
 */
export async function updateRequestInTx(
  tenantId: string,
  id: string,
  input: PurchaseRequestInput,
  publish: boolean | undefined
): Promise<PurchaseRequestView> {
  const current = await getOwnRequestInTx(tenantId, id, true);
  if (current.status === 'awarded') {
    throw new PurchaseRequestError(409, 'REQUEST_AWARDED', 'تمت ترسية هذا الطلب، فلا يمكن تعديله.');
  }
  const today = libyaToday();
  const reopening = publish === true || (publish === undefined && current.status === 'open');
  if (reopening) checkDeadline(input.deadline, today);
  checkContact(input);
  let status: PurchaseRequestStatus = current.status;
  if (publish === true) status = 'open';
  else if (publish === false) status = 'frozen';
  else if (current.status === 'closed' && input.deadline >= today) status = 'frozen';
  if (status === 'open' && current.status !== 'open') {
    await txQuery('SELECT pg_advisory_xact_lock(hashtext($1))', [`ppr:${tenantId}`]);
    if (current.status === 'closed' && (await countActiveInTx(tenantId, id)) >= MAX_ACTIVE_REQUESTS) {
      throw new PurchaseRequestError(409, 'ACTIVE_LIMIT_REACHED', `لا يمكن أن يكون لديك أكثر من ${MAX_ACTIVE_REQUESTS} طلبات منشورة أو مجمّدة معاً.`);
    }
  }
  await txQuery(
    `UPDATE public.public_purchase_requests SET
       item = $3, quantity = $4, unit = $5, city = $6, deadline = $7, note = $8, contact_name = $9,
       contact_phone = $10, contact_whatsapp = $11, contact_email = $12, status = $13,
       closed_at = CASE WHEN $13 = 'closed' THEN closed_at ELSE NULL END, updated_at = NOW()
     WHERE tenant_id = $1 AND id = $2`,
    [
      tenantId, id, input.item, input.quantity, input.unit, input.city, input.deadline, input.note,
      input.contactName, input.contactPhone, input.contactWhatsapp, input.contactEmail, status,
    ]
  );
  return getOwnRequestInTx(tenantId, id);
}

export async function deleteRequestInTx(tenantId: string, id: string): Promise<void> {
  if (!isValidUuid(id)) throw notFound();
  const res = await txQuery('DELETE FROM public.public_purchase_requests WHERE tenant_id = $1 AND id = $2', [tenantId, id]);
  if (!res.rowCount) throw notFound();
}

interface OfferRow {
  id: string;
  request_id: string;
  supplier_name: string;
  supplier_company: string;
  supplier_phone: string;
  price: string | null;
  note: string;
  status: PurchaseOfferStatus;
  seen_at: Date | null;
  created_at: Date;
}

const mapOffer = (o: OfferRow): PurchaseOfferView => ({
  id: o.id,
  requestId: o.request_id,
  supplierName: o.supplier_name,
  supplierCompany: o.supplier_company,
  supplierPhone: o.supplier_phone,
  price: o.price === null ? null : Number(o.price),
  note: o.note,
  status: o.status,
  isNew: o.seen_at === null,
  createdAt: o.created_at.toISOString(),
});

/** Offers of one request; opening them marks them seen (`isNew` still tells which were new). */
export async function listOffersInTx(tenantId: string, requestId: string): Promise<PurchaseOfferView[]> {
  await getOwnRequestInTx(tenantId, requestId);
  const res = await txQuery<OfferRow>(
    `SELECT id, request_id, supplier_name, supplier_company, supplier_phone, price::text AS price, note, status, seen_at, created_at
     FROM public.public_purchase_offers WHERE tenant_id = $1 AND request_id = $2
     ORDER BY (status = 'accepted') DESC, created_at DESC`,
    [tenantId, requestId]
  );
  await txQuery(
    'UPDATE public.public_purchase_offers SET seen_at = NOW() WHERE tenant_id = $1 AND request_id = $2 AND seen_at IS NULL',
    [tenantId, requestId]
  );
  return res.rows.map(mapOffer);
}

export async function countNewOffersInTx(tenantId: string): Promise<number> {
  const res = await txQuery<{ n: string }>(
    'SELECT COUNT(*)::text AS n FROM public.public_purchase_offers WHERE tenant_id = $1 AND seen_at IS NULL',
    [tenantId]
  );
  return Number(res.rows[0]?.n ?? 0);
}

/** Accept (closes the request as «تمت الترسية») or reject an offer. */
export async function decideOfferInTx(
  tenantId: string,
  requestId: string,
  offerId: string,
  decision: 'accepted' | 'rejected'
): Promise<PurchaseRequestView> {
  const request = await getOwnRequestInTx(tenantId, requestId, true);
  if (!isValidUuid(offerId)) throw new PurchaseRequestError(404, 'OFFER_NOT_FOUND', 'العرض غير موجود.');
  if (request.status === 'awarded') {
    throw new PurchaseRequestError(409, 'REQUEST_AWARDED', 'تمت ترسية هذا الطلب على عرض آخر.');
  }
  const res = await txQuery(
    `UPDATE public.public_purchase_offers SET status = $4, decided_at = NOW(), seen_at = COALESCE(seen_at, NOW())
     WHERE tenant_id = $1 AND request_id = $2 AND id = $3`,
    [tenantId, requestId, offerId, decision]
  );
  if (!res.rowCount) throw new PurchaseRequestError(404, 'OFFER_NOT_FOUND', 'العرض غير موجود.');
  if (decision === 'accepted') {
    await txQuery(
      `UPDATE public.public_purchase_requests SET status = 'awarded', awarded_offer_id = $3, closed_at = NOW(), updated_at = NOW()
       WHERE tenant_id = $1 AND id = $2`,
      [tenantId, requestId, offerId]
    );
  }
  return getOwnRequestInTx(tenantId, requestId);
}

// ---------------------------------------------------------------- public (no sign-in)

interface PublicRow {
  id: string;
  item: string;
  quantity: string;
  unit: string;
  city: string;
  deadline: string;
  note: string;
  created_at: Date;
  company_name: string | null;
  company_slug: string | null;
  company_industry: string | null;
  contact_name: string;
  contact_phone: string;
  contact_whatsapp: string;
  contact_email: string;
}

export async function listPublicRequests(): Promise<PublicPurchaseRequest[]> {
  const res = await getPool().query<PublicRow>(
    `SELECT id, item, quantity::text AS quantity, unit, city, to_char(deadline, 'YYYY-MM-DD') AS deadline, note, created_at,
            company_name, company_slug, company_industry, contact_name, contact_phone, contact_whatsapp, contact_email
     FROM public.public_list_purchase_requests()`
  );
  return res.rows.map((r) => {
    const contact: PublicPurchaseRequest['contact'] = {};
    if (r.contact_name.trim()) contact.contactName = r.contact_name.trim();
    if (r.contact_phone.trim()) contact.contactPhone = r.contact_phone.trim();
    if (r.contact_whatsapp.trim()) contact.contactWhatsapp = r.contact_whatsapp.trim();
    if (r.contact_email.trim()) contact.contactEmail = r.contact_email.trim();
    return {
      id: r.id,
      item: r.item,
      quantity: Number(r.quantity),
      unit: r.unit,
      city: r.city,
      deadline: r.deadline,
      note: r.note,
      createdAt: r.created_at.toISOString(),
      buyerLabel: r.company_name?.trim() || genericBuyerLabel(r.city, r.company_industry),
      buyerSlug: r.company_name ? r.company_slug : null,
      contact: Object.keys(contact).length ? contact : null,
    };
  });
}

const SUBMIT_ERRORS: Record<string, [number, string]> = {
  PPR_NOT_OPEN: [404, 'هذا الطلب لم يعد متاحاً لاستقبال العروض.'],
  PPR_BAD_PHONE: [400, 'رقم الهاتف غير صحيح.'],
  PPR_PHONE_LIMIT_REQUEST: [429, 'أرسلت عدة عروض لهذا الطلب من نفس الرقم. تواصل مع الشركة مباشرة.'],
  PPR_PHONE_LIMIT_DAY: [429, 'تجاوزت عدد العروض المسموح به اليوم من هذا الرقم. حاول غداً.'],
  PPR_SOURCE_LIMIT: [429, 'أُرسلت عروض كثيرة من هذا الجهاز. حاول بعد ساعة.'],
};

/** Hash of the sender's address for limits only (salted, never stored in clear). */
export function sourceHash(ip: string | undefined): string {
  if (!ip) return '';
  const salt = process.env.JWT_SECRET || 'duha';
  return createHash('sha256').update(`ppr|${salt}|${ip}`).digest('hex').slice(0, 32);
}

export async function submitPublicOffer(requestId: string, input: PublicOfferInput, ip: string | undefined): Promise<void> {
  if (!isValidUuid(requestId)) throw new PurchaseRequestError(404, 'PPR_NOT_OPEN', SUBMIT_ERRORS.PPR_NOT_OPEN[1]);
  try {
    await getPool().query('SELECT public.public_submit_purchase_offer($1, $2, $3, $4, $5, $6, $7)', [
      requestId, input.supplierName, input.supplierCompany, input.supplierPhone, input.price, input.note, sourceHash(ip),
    ]);
  } catch (err) {
    const msg = err instanceof Error ? err.message : '';
    const known = SUBMIT_ERRORS[msg];
    if (known) throw new PurchaseRequestError(known[0], msg, known[1]);
    throw err;
  }
}

// ---------------------------------------------------------------- super admin

interface AdminRow {
  id: string;
  tenant_id: string;
  tenant_name: string;
  tenant_slug: string;
  item: string;
  quantity: string;
  unit: string;
  city: string;
  deadline: string;
  status: PurchaseRequestStatus;
  admin_frozen: boolean;
  admin_freeze_reason: string;
  offers_count: string;
  created_at: Date;
}

export async function listAllRequestsInTx(opts: { search?: string; tenantId?: string }): Promise<AdminPurchaseRequestView[]> {
  const search = opts.search?.trim() || '';
  const tenantId = opts.tenantId && isValidUuid(opts.tenantId) ? opts.tenantId : null;
  const res = await txQuery<AdminRow>(
    `SELECT r.id, r.tenant_id, t.name AS tenant_name, t.slug AS tenant_slug, r.item, r.quantity::text AS quantity, r.unit,
            r.city, to_char(r.deadline, 'YYYY-MM-DD') AS deadline, r.status, r.admin_frozen, r.admin_freeze_reason,
            (SELECT COUNT(*) FROM public.public_purchase_offers o WHERE o.request_id = r.id)::text AS offers_count, r.created_at
     FROM public.public_purchase_requests r JOIN public.tenants t ON t.id = r.tenant_id
     WHERE ($1::uuid IS NULL OR r.tenant_id = $1::uuid)
       AND ($2 = '' OR r.item ILIKE '%' || $2 || '%' OR r.city ILIKE '%' || $2 || '%' OR t.name ILIKE '%' || $2 || '%' OR t.slug ILIKE '%' || $2 || '%')
     ORDER BY r.created_at DESC LIMIT 500`,
    [tenantId, search.replace(/[%_\\]/g, (c) => `\\${c}`)]
  );
  return res.rows.map((r) => ({
    id: r.id,
    tenantId: r.tenant_id,
    tenantName: r.tenant_name,
    tenantSlug: r.tenant_slug,
    item: r.item,
    quantity: Number(r.quantity),
    unit: r.unit,
    city: r.city,
    deadline: r.deadline,
    status: r.status,
    adminFrozen: r.admin_frozen,
    adminFreezeReason: r.admin_freeze_reason,
    offersCount: Number(r.offers_count),
    createdAt: r.created_at.toISOString(),
  }));
}

interface Actor {
  actorUserId: string;
  actorUsername: string;
}

async function findForAdminInTx(id: string): Promise<{ tenant_id: string; item: string; admin_frozen: boolean }> {
  if (!isValidUuid(id)) throw notFound();
  const res = await txQuery<{ tenant_id: string; item: string; admin_frozen: boolean }>(
    'SELECT tenant_id, item, admin_frozen FROM public.public_purchase_requests WHERE id = $1 FOR UPDATE',
    [id]
  );
  if (!res.rows[0]) throw notFound();
  return res.rows[0];
}

export async function adminSetFrozenInTx(id: string, frozen: boolean, reason: string, actor: Actor): Promise<void> {
  const reasonText = reason.trim();
  if (frozen && reasonText.length < 3) {
    throw new PurchaseRequestError(400, 'FREEZE_REASON_REQUIRED', 'اكتب سبب التجميد (3 أحرف على الأقل)، فالشركة تراه.');
  }
  const row = await findForAdminInTx(id);
  await txQuery(
    `UPDATE public.public_purchase_requests SET admin_frozen = $2, admin_freeze_reason = $3,
       admin_frozen_at = CASE WHEN $2 THEN NOW() ELSE NULL END, updated_at = NOW() WHERE id = $1`,
    [id, frozen, frozen ? reasonText : '']
  );
  await recordSuperAdminAuditInTx({
    ...actor,
    actionType: frozen ? 'PURCHASE_REQUEST_FROZEN' : 'PURCHASE_REQUEST_UNFROZEN',
    targetTenantId: row.tenant_id,
    targetEntityId: id,
    reason: frozen ? reasonText : reasonText || null,
    details: { item: row.item },
  });
}

export async function adminDeleteRequestInTx(id: string, reason: string, actor: Actor): Promise<void> {
  const reasonText = reason.trim();
  if (reasonText.length < 3) {
    throw new PurchaseRequestError(400, 'DELETE_REASON_REQUIRED', 'اكتب سبب الحذف (3 أحرف على الأقل).');
  }
  const row = await findForAdminInTx(id);
  await txQuery('DELETE FROM public.public_purchase_requests WHERE id = $1', [id]);
  await recordSuperAdminAuditInTx({
    ...actor,
    actionType: 'PURCHASE_REQUEST_DELETED',
    targetTenantId: row.tenant_id,
    targetEntityId: id,
    reason: reasonText,
    details: { item: row.item },
  });
}
