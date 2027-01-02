import { formatInvoiceNumber, invoiceCounterKey, invoiceSeqOf } from '../../../src/config/invoiceNumbers';
import { requireTenantContext, txQuery } from '../tenantContext';

export interface GenerateIdParams {
  type: string;
  customerName?: string;
  extraText?: string;
  yearOverride?: number;
}

export interface GeneratedIdResult {
  success: boolean;
  id: string;
  seq: number;
  counterKey: string;
  counters: Record<string, number>;
}

const yearOf = (params: GenerateIdParams) => params.yearOverride || new Date().getFullYear();

function resolveCounterKey(params: GenerateIdParams): string {
  const { type } = params;
  const invoiceKey = invoiceCounterKey(type, yearOf(params));
  if (invoiceKey) return invoiceKey;
  if (type === 'shp' || type === 'letter') return 'ref';
  if (type === 'pinv') return 'pinv';
  return type;
}

async function scanExistingMaxSequence(counterKey: string): Promise<number> {
  let maxFound = 0;

  if (counterKey.startsWith('INV-')) {
    const rows = await txQuery<{ id: string }>('SELECT id FROM public.invoices WHERE id LIKE $1', [`${counterKey}-%`]);
    for (const r of rows.rows) maxFound = Math.max(maxFound, invoiceSeqOf(r.id, counterKey));
  } else if (counterKey === 'ref') {
    const rows = await txQuery<{ id: string }>(
      `SELECT id FROM public.invoices
       UNION ALL SELECT id FROM public.letters
       UNION ALL SELECT id FROM public.shipping_orders`
    );
    for (const r of rows.rows) {
      if (!r.id || r.id.includes('PINV')) continue;
      const m = r.id.match(/^Ref-(\d+)/i);
      if (m) {
        const n = Number.parseInt(m[1], 10);
        if (n > maxFound) maxFound = n;
      }
    }
  } else if (counterKey === 'pinv') {
    const rows = await txQuery<{ id: string }>('SELECT id FROM public.purchase_invoices');
    for (const r of rows.rows) {
      const m = r.id?.match(/^Ref-(\d+)-PINV/i);
      if (m) {
        const n = Number.parseInt(m[1], 10);
        if (n > maxFound) maxFound = n;
      }
    }
  } else if (counterKey === 'wo') {
    const rows = await txQuery<{ id: string }>('SELECT id FROM public.work_orders');
    for (const r of rows.rows) {
      const m = r.id?.match(/^WO-(?:\d+-)?(\d+)/i);
      if (m) {
        const n = Number.parseInt(m[1], 10);
        if (n > maxFound) maxFound = n;
      }
    }
  } else if (counterKey === 'sn') {
    const rows = await txQuery<{ items: unknown }>('SELECT items FROM public.work_orders');
    for (const r of rows.rows) {
      if (!Array.isArray(r.items)) continue;
      for (const it of r.items) {
        if (typeof it === 'object' && it !== null && 'serialNumber' in it) {
          const snStr = String((it as { serialNumber: unknown }).serialNumber ?? '').trim();
          const m = snStr.match(/^SN-(?:\d+-)?(\d+)/i) || snStr.match(/^(?:SN-)?(\d+)$/i);
          if (m) {
            const n = Number.parseInt(m[1], 10);
            if (Number.isFinite(n) && n > maxFound) maxFound = n;
          }
        }
      }
    }
  }

  return maxFound;
}

function formatGeneratedId(params: GenerateIdParams, seq: number): string {
  const { type, customerName = '', extraText = '' } = params;
  const targetYear = yearOf(params);
  const invoiceKey = invoiceCounterKey(type, targetYear);
  if (invoiceKey) return formatInvoiceNumber(invoiceKey, seq);

  const pad = String(seq).padStart(3, '0');
  const safeCustomerClean = customerName.replace(/[\/\\:*?"<>|]/g, '').trim();
  const safeCustomer = safeCustomerClean ? `-${safeCustomerClean}-` : '-';

  if (type === 'pinv') {
    return safeCustomerClean
      ? `Ref-${pad}-PINV-${targetYear}-${safeCustomerClean}`.replace(/--+/g, '-')
      : `Ref-${pad}-PINV-${targetYear}`;
  }
  if (type === 'letter') {
    const safeExtraClean = extraText.replace(/[\/\\:*?"<>|]/g, '').trim();
    return `Ref-${pad}-${safeCustomerClean || 'بدون_اسم'}-${safeExtraClean || 'رسالة'}-${targetYear}`.replace(
      /--+/g,
      '-'
    );
  }
  if (type === 'shp') return `Ref-${pad}-SHP${safeCustomer}${targetYear}`;

  const pad4 = String(seq).padStart(4, '0');
  if (type === 'wo') return `WO-${targetYear}-${pad4}`;
  if (type === 'sn') return `SN-${targetYear}-${pad4}`;
  return pad4;
}

/**
 * Atomically increments the tenant-scoped counter in `tenant_counters` within an active RLS transaction
 * and formats the ID. Everything but invoices matches `electron/database/idGenerator.cjs`.
 */
export async function generateNextIdInTx(params: GenerateIdParams): Promise<GeneratedIdResult> {
  const ctx = requireTenantContext();
  if (!ctx.tenantId) {
    throw new Error('[ID Gen] يتطلب توليد الأرقام التسلسلية وجود tenantId نشط.');
  }

  const counterKey = resolveCounterKey(params);
  const maxFound = await scanExistingMaxSequence(counterKey);

  // If maxFound > 0, reconcile baseline before atomic +1 increment
  if (maxFound > 0) {
    await txQuery(
      `INSERT INTO public.tenant_counters (tenant_id, counter_key, current_value, updated_at)
       VALUES ($1, $2, $3, NOW())
       ON CONFLICT (tenant_id, counter_key)
       DO UPDATE SET
         current_value = GREATEST(public.tenant_counters.current_value, $3),
         updated_at = NOW()`,
      [ctx.tenantId, counterKey, maxFound]
    );
  }

  // Exact atomic +1 increment guarded by PostgreSQL row lock on (tenant_id, counter_key)
  const seqRes = await txQuery<{ current_value: string | number }>(
    `INSERT INTO public.tenant_counters (tenant_id, counter_key, current_value, updated_at)
     VALUES ($1, $2, 1, NOW())
     ON CONFLICT (tenant_id, counter_key)
     DO UPDATE SET
       current_value = public.tenant_counters.current_value + 1,
       updated_at = NOW()
     RETURNING current_value`,
    [ctx.tenantId, counterKey]
  );

  const seq = Number(seqRes.rows[0]?.current_value ?? 1);
  const allRes = await txQuery<{ counter_key: string; current_value: string | number }>(
    'SELECT counter_key, current_value FROM public.tenant_counters'
  );
  const counters: Record<string, number> = {};
  for (const row of allRes.rows) {
    counters[row.counter_key] = Number(row.current_value) + 1;
  }

  return {
    success: true,
    id: formatGeneratedId(params, seq),
    seq,
    counterKey,
    counters,
  };
}
