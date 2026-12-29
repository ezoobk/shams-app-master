import type { Response } from 'express';
import { getPool } from '../../db/pool';
import { isValidUuid, runInTenantTransaction, txQuery } from '../../db/tenantContext';
import type { ApiRecord } from '../../db/repos/collectionMappings';
import { getDefaultAppLogger } from '../../middleware/requestLogger';
import { tryNormalizePhoneNumber } from './notificationCrypto';
import { queueNotificationInTxAndSchedule } from './notificationDispatcher';
import { getRawNotificationSettingsInTx } from './notificationService';
import type { NotificationEventType } from './notificationTypes';
import { FALLBACK_COMPANY_NAME_AR } from '../../../src/config/platformBrand';
import { applyFeatureOverrides } from '../../../src/config/featureMap';

export interface NotificationTriggerCandidate {
  eventType: NotificationEventType;
  recipientPhone: string | null;
  useAdminPhoneFallback?: boolean;
  dedupKey: string;
  variables: Record<string, string | number | null | undefined>;
}

const DISBURSEMENT_HR_TYPES = new Set(['advance', 'bonus', 'allowance']);

const HR_TRANSACTION_LABELS: Record<string, string> = {
  advance: 'سند صرف سلفة',
  bonus: 'سند صرف مكافأة',
  allowance: 'سند صرف بدل',
};

async function tenantHasNotificationsEnabledInTx(tenantId: string): Promise<{
  allowed: boolean;
  companyName: string;
  adminPhone: string | null;
}> {
  const subRes = await txQuery<{ features: unknown; feature_overrides: unknown; industry: string | null; tenant_name: string }>(
    `SELECT p.features, s.feature_overrides, t.settings->>'industry' AS industry, t.name AS tenant_name
     FROM public.tenants t
     LEFT JOIN public.subscriptions s ON s.tenant_id = t.id
     LEFT JOIN public.plans p ON p.code = COALESCE(s.plan_code, NULLIF(t.plan, ''), 'starter')
     WHERE t.id = $1
     LIMIT 1`,
    [tenantId]
  );
  const row = subRes.rows[0];
  if (!row) {
    return { allowed: false, companyName: FALLBACK_COMPANY_NAME_AR, adminPhone: null };
  }
  const planFeatures = Array.isArray(row.features) ? row.features.map(String) : [];
  const features = applyFeatureOverrides(planFeatures, row.feature_overrides, row.industry);
  if (!features.includes('notifications')) {
    return { allowed: false, companyName: row.tenant_name || FALLBACK_COMPANY_NAME_AR, adminPhone: null };
  }
  const settings = await getRawNotificationSettingsInTx(tenantId);
  if (!settings?.is_enabled) {
    return { allowed: false, companyName: row.tenant_name || FALLBACK_COMPANY_NAME_AR, adminPhone: null };
  }
  return {
    allowed: true,
    companyName: row.tenant_name || FALLBACK_COMPANY_NAME_AR,
    adminPhone: tryNormalizePhoneNumber(settings.default_admin_phone),
  };
}

async function lookupCustomerPhoneInTx(
  tenantId: string,
  item: ApiRecord
): Promise<string | null> {
  const inline = tryNormalizePhoneNumber(
    typeof item.customerPhone === 'string'
      ? item.customerPhone
      : typeof item.phone === 'string'
        ? item.phone
        : null
  );
  if (inline) return inline;

  const customerId = typeof item.customerId === 'string' ? item.customerId.trim() : '';
  const customerName = typeof item.customerName === 'string' ? item.customerName.trim() : '';
  if (!customerId && !customerName) return null;

  const res = await txQuery<{ phone: string | null }>(
    `SELECT phone
     FROM public.customers
     WHERE tenant_id = $1
       AND (($2 <> '' AND id = $2) OR ($3 <> '' AND name = $3))
     ORDER BY (id = $2) DESC
     LIMIT 1`,
    [tenantId, customerId, customerName]
  );
  return tryNormalizePhoneNumber(res.rows[0]?.phone);
}

async function lookupEmployeePhoneInTx(
  tenantId: string,
  employeeId: string
): Promise<string | null> {
  if (!employeeId.trim()) return null;
  const res = await txQuery<{ phone: string | null }>(
    `SELECT phone
     FROM public.hr_employees
     WHERE tenant_id = $1 AND id = $2
     LIMIT 1`,
    [tenantId, employeeId.trim()]
  );
  return tryNormalizePhoneNumber(res.rows[0]?.phone);
}

/**
 * Inspects newly inserted (`xmax = 0`) collection rows inside the active transaction and prepares
 * non-blocking notification candidates without ever throwing or disrupting the main mutation.
 */
export async function collectCollectionInsertNotificationsInTx(
  tenantId: string,
  table: string,
  insertedItems: ApiRecord[]
): Promise<NotificationTriggerCandidate[]> {
  if (!isValidUuid(tenantId) || insertedItems.length === 0) return [];
  if (
    table !== 'invoices' &&
    table !== 'hr_transactions' &&
    table !== 'hr_settlements' &&
    table !== 'hr_payroll_records'
  ) {
    return [];
  }

  try {
    const status = await tenantHasNotificationsEnabledInTx(tenantId);
    if (!status.allowed) return [];

    const candidates: NotificationTriggerCandidate[] = [];

    if (table === 'invoices') {
      for (const item of insertedItems) {
        const invoiceId = String(item.id ?? '').trim();
        if (!invoiceId || item.type === 'deleted') continue;
        const phone = await lookupCustomerPhoneInTx(tenantId, item);
        if (!phone) continue;
        const amountNum = Number(item.netTotal ?? item.net_total ?? item.total ?? 0);
        candidates.push({
          eventType: 'invoice_created',
          recipientPhone: phone,
          dedupKey: `invoice_created:${invoiceId}`,
          variables: {
            customer_name: String(item.customerName ?? item.customer_name ?? 'العميل الكريم'),
            invoice_number: invoiceId,
            amount: Number.isFinite(amountNum) ? amountNum.toFixed(3) : '0.000',
            currency: 'د.ل',
            date: String(item.date ?? new Date().toISOString().slice(0, 10)),
            company_name: status.companyName,
          },
        });
      }
      return candidates;
    }

    if (table === 'hr_transactions') {
      for (const item of insertedItems) {
        const txType = String(item.type ?? '').trim();
        if (!DISBURSEMENT_HR_TYPES.has(txType)) continue;
        const txId = String(item.id ?? '').trim();
        const empId = String(item.employeeId ?? item.employee_id ?? '').trim();
        if (!txId || !empId) continue;
        const phone = (await lookupEmployeePhoneInTx(tenantId, empId)) ?? status.adminPhone;
        if (!phone) continue;
        const amountNum = Number(item.amount ?? 0);
        candidates.push({
          eventType: 'voucher_disbursement',
          recipientPhone: phone,
          dedupKey: `voucher_disbursement:hr_transactions:${txId}`,
          variables: {
            voucher_label: HR_TRANSACTION_LABELS[txType] ?? 'سند صرف',
            employee_name: String(item.employeeName ?? item.employee_name ?? 'الموظف'),
            amount: Number.isFinite(amountNum) ? amountNum.toFixed(3) : '0.000',
            currency: 'د.ل',
            date: String(item.date ?? new Date().toISOString().slice(0, 10)),
            notes: String(item.reason ?? item.notes ?? 'بدون ملاحظات'),
            company_name: status.companyName,
          },
        });
      }
      return candidates;
    }

    if (table === 'hr_settlements') {
      for (const item of insertedItems) {
        const sid = String(item.id ?? '').trim();
        const empId = String(item.employeeId ?? item.employee_id ?? '').trim();
        if (!sid || !empId) continue;
        const phone = (await lookupEmployeePhoneInTx(tenantId, empId)) ?? status.adminPhone;
        if (!phone) continue;
        const amountNum = Number(item.netPayable ?? item.net_payable ?? 0);
        candidates.push({
          eventType: 'voucher_disbursement',
          recipientPhone: phone,
          dedupKey: `voucher_disbursement:hr_settlements:${sid}`,
          variables: {
            voucher_label: 'سند صرف مخالصة نهاية خدمة',
            employee_name: String(item.employeeName ?? item.employee_name ?? 'الموظف'),
            amount: Number.isFinite(amountNum) ? amountNum.toFixed(3) : '0.000',
            currency: 'د.ل',
            date: String(item.settlementDate ?? item.settlement_date ?? new Date().toISOString().slice(0, 10)),
            notes: String(item.reason ?? item.notes ?? 'مخالصة معتمدة'),
            company_name: status.companyName,
          },
        });
      }
      return candidates;
    }

    // `hr_payroll_records`
    if (status.adminPhone) {
      for (const item of insertedItems) {
        if (!item.isApproved && !item.is_approved) continue;
        const pid = String(item.id ?? '').trim();
        if (!pid) continue;
        const totalNet = Number(item.totalNet ?? item.total_net ?? 0);
        candidates.push({
          eventType: 'voucher_disbursement',
          recipientPhone: status.adminPhone,
          dedupKey: `voucher_disbursement:hr_payroll:${pid}`,
          variables: {
            voucher_label: 'اعتماد كشف رواتب',
            employee_name: `شهر ${String(item.month ?? '')}`,
            amount: Number.isFinite(totalNet) ? totalNet.toFixed(3) : '0.000',
            currency: 'د.ل',
            date: String(item.payoutDate ?? item.payout_date ?? new Date().toISOString().slice(0, 10)),
            notes: String(item.notes ?? 'صرف الرواتب المعتمدة'),
            company_name: status.companyName,
          },
        });
      }
    }
    return candidates;
  } catch (err) {
    getDefaultAppLogger().warn(
      { tenantId, table, err: err instanceof Error ? err.message : 'collect_failed' },
      'notification_collect_skipped'
    );
    return [];
  }
}

async function runNotificationTriggersAsync(
  tenantId: string,
  userId: string,
  candidates: NotificationTriggerCandidate[]
): Promise<void> {
  if (!isValidUuid(tenantId) || candidates.length === 0) return;

  try {
    const postCommitActions: Array<() => void> = [];
    await runInTenantTransaction(
      async () => {
        const status = await tenantHasNotificationsEnabledInTx(tenantId);
        if (!status.allowed) return;

        for (const candidate of candidates) {
          const recipient = candidate.useAdminPhoneFallback
            ? candidate.recipientPhone || status.adminPhone
            : candidate.recipientPhone;
          if (!recipient) continue;

          const queued = await queueNotificationInTxAndSchedule(
            {
              tenantId,
              eventType: candidate.eventType,
              recipientPhone: recipient,
              dedupKey: candidate.dedupKey,
              requireEnabled: true,
              variables: {
                company_name: status.companyName,
                ...candidate.variables,
              },
            },
            userId
          );
          if (queued.reserved.log) {
            postCommitActions.push(queued.schedule);
          }
        }
      },
      {
        pool: getPool(),
        context: {
          tenantId,
          isSuperAdmin: false,
          userId,
          role: 'worker',
        },
      }
    );

    for (const scheduleFn of postCommitActions) {
      scheduleFn();
    }
  } catch (err) {
    getDefaultAppLogger().warn(
      { tenantId, err: err instanceof Error ? err.message : 'trigger_dispatch_failed' },
      'notification_trigger_nonfatal_error'
    );
  }
}

/** Fires collection notifications strictly AFTER HTTP transaction commit without blocking callers. */
export function scheduleCollectionNotificationsAfterCommit(
  res: Response,
  tenantId: string | null | undefined,
  userId: string,
  candidates: NotificationTriggerCandidate[]
): void {
  if (!tenantId || !isValidUuid(tenantId) || candidates.length === 0) return;
  res.once('finish', () => {
    if (res.statusCode >= 200 && res.statusCode < 400) {
      void runNotificationTriggersAsync(tenantId, userId, candidates);
    }
  });
}

/** Fires lifecycle subscription notifications (`subscription_activated`, `subscription_expiry`) post-commit. */
export function scheduleLifecycleNotificationAfterCommit(
  res: Response,
  input: {
    tenantId: string | null | undefined;
    userId: string;
    eventType: 'subscription_activated' | 'subscription_expiry';
    dedupKey: string;
    variables: Record<string, string | number | null | undefined>;
  }
): void {
  const { tenantId, userId, eventType, dedupKey, variables } = input;
  if (!tenantId || !isValidUuid(tenantId)) return;
  res.once('finish', () => {
    if (res.statusCode >= 200 && res.statusCode < 400) {
      void runNotificationTriggersAsync(tenantId, userId, [
        {
          eventType,
          recipientPhone: null,
          useAdminPhoneFallback: true,
          dedupKey,
          variables,
        },
      ]);
    }
  });
}
