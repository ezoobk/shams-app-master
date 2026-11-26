import crypto from 'node:crypto';
import { txQuery } from '../db/tenantContext';
import {
  getBillingCycleDays,
  hashVoucherCode,
  toIsoOrNull,
  type BillingCycleType,
} from './billingService';

export interface IssuedVoucherResult {
  id: string;
  code: string;
  codePrefix: string;
  planCode: string;
  billingCycle: BillingCycleType;
  durationDays: number;
  expiresAt: string | null;
  createdAt: string;
}

export interface VoucherRecordView {
  id: string;
  codePrefix: string;
  planCode: string;
  billingCycle: BillingCycleType;
  durationDays: number;
  isRedeemed: boolean;
  redeemedByTenantId: string | null;
  redeemedTenantSlug: string | null;
  redeemedTenantName: string | null;
  redeemedByUserId: string | null;
  redeemedAt: string | null;
  expiresAt: string | null;
  createdBy: string | null;
  createdAt: string;
}

const VOUCHER_CHARSET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

function generateFormattedVoucherCode(): string {
  const groups: string[] = [];
  for (let g = 0; g < 3; g++) {
    let segment = '';
    const bytes = crypto.randomBytes(4);
    for (let i = 0; i < 4; i++) {
      segment += VOUCHER_CHARSET[bytes[i] % VOUCHER_CHARSET.length];
    }
    groups.push(segment);
  }
  return `SHMS-${groups.join('-')}`;
}

export async function adminGenerateVouchersInTx(opts: {
  planCode: string;
  billingCycle: BillingCycleType;
  durationDays?: number;
  count?: number;
  expiresAt?: string | null;
  createdBy: string;
}): Promise<IssuedVoucherResult[]> {
  const count = Math.max(1, Math.min(opts.count ?? 1, 20));
  const durationDays = Math.max(
    1,
    Math.min(opts.durationDays ?? getBillingCycleDays(opts.billingCycle), 3650)
  );
  const results: IssuedVoucherResult[] = [];

  for (let i = 0; i < count; i++) {
    const rawCode = generateFormattedVoucherCode();
    const { hash } = hashVoucherCode(rawCode);
    const displayPrefix = rawCode.slice(0, 9);

    const createdRes = await txQuery<{
      id: string;
      code_prefix: string;
      plan_code: string;
      billing_cycle: string;
      duration_days: number;
      expires_at: string | Date | null;
      created_at: string | Date;
    }>('SELECT * FROM public.admin_create_voucher($1, $2, $3, $4, $5, $6, $7)', [
      hash,
      displayPrefix,
      opts.planCode,
      opts.billingCycle,
      durationDays,
      opts.expiresAt ?? null,
      opts.createdBy,
    ]);
    const row = createdRes.rows[0];
    results.push({
      id: row.id,
      code: rawCode,
      codePrefix: row.code_prefix,
      planCode: row.plan_code,
      billingCycle: row.billing_cycle as BillingCycleType,
      durationDays: Number(row.duration_days),
      expiresAt: toIsoOrNull(row.expires_at),
      createdAt: toIsoOrNull(row.created_at) ?? new Date().toISOString(),
    });
  }

  return results;
}

export async function adminListVouchersInTx(limit = 50): Promise<VoucherRecordView[]> {
  interface VoucherDbRow {
    id: string;
    code_prefix: string;
    plan_code: string;
    billing_cycle: string;
    duration_days: number;
    is_redeemed: boolean;
    redeemed_by_tenant_id: string | null;
    redeemed_tenant_slug: string | null;
    redeemed_tenant_name: string | null;
    redeemed_by_user_id: string | null;
    redeemed_at: string | Date | null;
    expires_at: string | Date | null;
    created_by: string | null;
    created_at: string | Date;
  }
  const res = await txQuery<VoucherDbRow>('SELECT * FROM public.admin_list_vouchers($1)', [limit]);

  return res.rows.map((r) => ({
    id: r.id,
    codePrefix: r.code_prefix,
    planCode: r.plan_code,
    billingCycle: r.billing_cycle as BillingCycleType,
    durationDays: Number(r.duration_days),
    isRedeemed: Boolean(r.is_redeemed),
    redeemedByTenantId: r.redeemed_by_tenant_id,
    redeemedTenantSlug: r.redeemed_tenant_slug,
    redeemedTenantName: r.redeemed_tenant_name,
    redeemedByUserId: r.redeemed_by_user_id,
    redeemedAt: toIsoOrNull(r.redeemed_at),
    expiresAt: toIsoOrNull(r.expires_at),
    createdBy: r.created_by,
    createdAt: toIsoOrNull(r.created_at) ?? new Date().toISOString(),
  }));
}
