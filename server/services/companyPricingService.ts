/**
 * Platform-owner pricing tools: a company's own price per cycle (founding customers, deals) and
 * platform-wide discount codes. Both run inside a super admin transaction only.
 */
import { isValidUuid, txQuery } from '../db/tenantContext';
import { BillingServiceError, toIsoOrNull } from './billingService';
import { recordSuperAdminAuditInTx } from './superAdminAuditService';
import { normalizeCustomPrices, type CustomPrices } from '../../src/config/planPricing';
import type { BillingCycle } from '../../src/config/billingCycles';

export interface TenantPricingView {
  tenantId: string;
  planCode: string;
  customPrices: CustomPrices;
  customPriceNote: string;
  setupFeePaid: boolean;
}

export async function setTenantPricingInTx(opts: {
  tenantId: string;
  customPrices: CustomPrices;
  note: string;
  /** Mark the setup fee as settled (or owed again) for this company. */
  setupFeePaid?: boolean;
  actorUserId: string;
  actorUsername: string;
}): Promise<TenantPricingView> {
  if (!isValidUuid(opts.tenantId)) {
    throw new BillingServiceError(400, 'INVALID_TENANT_ID', 'معرّف الشركة غير صالح.');
  }
  const prices = normalizeCustomPrices(opts.customPrices);
  const before = await txQuery<{ plan_code: string; custom_prices: unknown; custom_price_note: string; setup_fee_paid_at: Date | null }>(
    'SELECT plan_code, custom_prices, custom_price_note, setup_fee_paid_at FROM public.subscriptions WHERE tenant_id = $1 FOR UPDATE',
    [opts.tenantId]
  );
  const row = before.rows[0];
  if (!row) throw new BillingServiceError(404, 'SUBSCRIPTION_NOT_FOUND', 'لا يوجد اشتراك لهذه الشركة.');

  const updated = await txQuery<{ plan_code: string; custom_prices: unknown; custom_price_note: string; setup_fee_paid_at: Date | null }>(
    `UPDATE public.subscriptions
     SET custom_prices = $2::jsonb,
         custom_price_note = $3,
         setup_fee_paid_at = CASE
           WHEN $4::boolean IS NULL THEN setup_fee_paid_at
           WHEN $4::boolean THEN COALESCE(setup_fee_paid_at, NOW())
           ELSE NULL
         END,
         updated_at = NOW()
     WHERE tenant_id = $1
     RETURNING plan_code, custom_prices, custom_price_note, setup_fee_paid_at`,
    [opts.tenantId, JSON.stringify(prices), opts.note.trim().slice(0, 300), opts.setupFeePaid ?? null]
  );
  const after = updated.rows[0];
  await recordSuperAdminAuditInTx({
    actorUserId: opts.actorUserId,
    actorUsername: opts.actorUsername,
    actionType: 'TENANT_PRICE_CHANGED',
    targetTenantId: opts.tenantId,
    reason: opts.note.trim() || 'سعر خاص للشركة',
    details: {
      planCode: row.plan_code,
      from: normalizeCustomPrices(row.custom_prices),
      to: prices,
      setupFeePaid: after.setup_fee_paid_at !== null,
    },
  });
  return {
    tenantId: opts.tenantId,
    planCode: after.plan_code,
    customPrices: normalizeCustomPrices(after.custom_prices),
    customPriceNote: after.custom_price_note,
    setupFeePaid: after.setup_fee_paid_at !== null,
  };
}

export interface DiscountCodeView {
  id: string;
  code: string;
  description: string;
  kind: 'percent' | 'fixed';
  value: number;
  planCodes: string[];
  billingCycles: BillingCycle[];
  maxUses: number | null;
  usedCount: number;
  expiresAt: string | null;
  isActive: boolean;
  createdAt: string;
}

export interface DiscountCodeInput {
  code: string;
  description: string;
  kind: 'percent' | 'fixed';
  value: number;
  planCodes: string[];
  billingCycles: BillingCycle[];
  maxUses: number | null;
  expiresAt: string | null;
  isActive: boolean;
}

interface DiscountCodeRow {
  id: string;
  code: string;
  description: string;
  kind: 'percent' | 'fixed';
  value: string;
  plan_codes: string[];
  billing_cycles: BillingCycle[];
  max_uses: number | null;
  used_count: number;
  expires_at: Date | null;
  is_active: boolean;
  created_at: Date;
}

const DISCOUNT_COLUMNS =
  'id, code, description, kind, value, plan_codes, billing_cycles, max_uses, used_count, expires_at, is_active, created_at';

function mapDiscount(r: DiscountCodeRow): DiscountCodeView {
  return {
    id: r.id,
    code: r.code,
    description: r.description,
    kind: r.kind,
    value: Number(r.value),
    planCodes: Array.isArray(r.plan_codes) ? r.plan_codes : [],
    billingCycles: Array.isArray(r.billing_cycles) ? r.billing_cycles : [],
    maxUses: r.max_uses,
    usedCount: r.used_count,
    expiresAt: toIsoOrNull(r.expires_at),
    isActive: r.is_active,
    createdAt: toIsoOrNull(r.created_at) ?? '',
  };
}

export async function listDiscountCodesInTx(): Promise<DiscountCodeView[]> {
  const res = await txQuery<DiscountCodeRow>(
    `SELECT ${DISCOUNT_COLUMNS} FROM public.discount_codes ORDER BY is_active DESC, created_at DESC LIMIT 500`
  );
  return res.rows.map(mapDiscount);
}

/** Creates a code, or updates it when `id` is given. The code text itself never changes after creation. */
export async function saveDiscountCodeInTx(opts: {
  id?: string;
  input: DiscountCodeInput;
  actorUserId: string;
  actorUsername: string;
}): Promise<DiscountCodeView> {
  const { input } = opts;
  if (input.kind === 'percent' && input.value > 100) {
    throw new BillingServiceError(400, 'DISCOUNT_INVALID', 'نسبة الخصم لا تتجاوز 100٪.');
  }
  const params = [
    input.description.trim(), input.kind, input.value, JSON.stringify(input.planCodes),
    JSON.stringify(input.billingCycles), input.maxUses, input.expiresAt, input.isActive,
  ];
  let row: DiscountCodeRow | undefined;
  if (opts.id) {
    if (!isValidUuid(opts.id)) throw new BillingServiceError(400, 'INVALID_ID', 'معرّف الكود غير صالح.');
    const res = await txQuery<DiscountCodeRow>(
      `UPDATE public.discount_codes
       SET description = $2, kind = $3, value = $4, plan_codes = $5::jsonb, billing_cycles = $6::jsonb,
           max_uses = $7, expires_at = $8, is_active = $9, updated_at = NOW()
       WHERE id = $1
       RETURNING ${DISCOUNT_COLUMNS}`,
      [opts.id, ...params]
    );
    row = res.rows[0];
    if (!row) throw new BillingServiceError(404, 'DISCOUNT_NOT_FOUND', 'كود الخصم غير موجود.');
  } else {
    const code = input.code.trim().toUpperCase();
    const taken = await txQuery('SELECT 1 FROM public.discount_codes WHERE code = $1', [code]);
    if ((taken.rowCount ?? 0) > 0) throw new BillingServiceError(409, 'DISCOUNT_CODE_TAKEN', 'هذا الكود مستخدم من قبل.');
    const res = await txQuery<DiscountCodeRow>(
      `INSERT INTO public.discount_codes (
         code, description, kind, value, plan_codes, billing_cycles, max_uses, expires_at, is_active, created_by
       )
       VALUES ($1, $2, $3, $4, $5::jsonb, $6::jsonb, $7, $8, $9, $10)
       RETURNING ${DISCOUNT_COLUMNS}`,
      [code, ...params, opts.actorUsername]
    );
    row = res.rows[0];
  }
  const view = mapDiscount(row);
  await recordSuperAdminAuditInTx({
    actorUserId: opts.actorUserId,
    actorUsername: opts.actorUsername,
    actionType: 'DISCOUNT_CODE_SAVED',
    targetEntityId: view.id,
    reason: `${opts.id ? 'تعديل' : 'إنشاء'} كود الخصم ${view.code}`,
    details: { code: view },
  });
  return view;
}
