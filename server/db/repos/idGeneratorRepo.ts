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

function resolveCounterKey(type: string): string {
  if (
    type === 'invP' ||
    type === 'invF' ||
    type === 'invTech' ||
    type === 'إنتاجية' ||
    type === 'shp' ||
    type === 'letter'
  ) {
    return 'ref';
  }
  if (type === 'pinv') return 'pinv';
  return type;
}

async function scanExistingMaxSequence(counterKey: string): Promise<number> {
  let maxFound = 0;

  if (counterKey === 'ref') {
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
  const { type, customerName = '', extraText = '', yearOverride } = params;
  const targetYear = yearOverride || new Date().getFullYear();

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
  if (type === 'invP') return `Ref-${pad}-INV-P${safeCustomer}${targetYear}`;
  if (type === 'invF') return `Ref-${pad}-INV-F${safeCustomer}${targetYear}`;
  if (type === 'invTech' || type === 'إنتاجية') return `Ref-${pad}-INV-T${safeCustomer}${targetYear}`;
  if (type === 'shp') return `Ref-${pad}-SHP${safeCustomer}${targetYear}`;

  const pad4 = String(seq).padStart(4, '0');
  if (type === 'wo') return `WO-${targetYear}-${pad4}`;
  if (type === 'sn') return `SN-${targetYear}-${pad4}`;
  return pad4;
}

/** Reserves `count` consecutive numbers at once (an issue of many orders), after the largest one in use. */
export async function reserveIdsInTx(type: 'wo' | 'sn', count: number): Promise<string[]> {
  if (count <= 0) return [];
  const ctx = requireTenantContext();
  if (!ctx.tenantId) throw new Error('[ID Gen] يتطلب توليد الأرقام التسلسلية وجود tenantId نشط.');
  // The counter's row is locked first, so numbers saved meanwhile by another issue are seen by the scan.
  await txQuery(
    `INSERT INTO public.tenant_counters (tenant_id, counter_key, current_value, updated_at) VALUES ($1, $2, 0, NOW())
     ON CONFLICT (tenant_id, counter_key) DO UPDATE SET updated_at = NOW()`,
    [ctx.tenantId, type]
  );
  const used = await scanExistingMaxSequence(type);
  const res = await txQuery<{ current_value: string | number }>(
    `UPDATE public.tenant_counters SET current_value = GREATEST(current_value, $3) + $4, updated_at = NOW()
     WHERE tenant_id = $1 AND counter_key = $2 RETURNING current_value`,
    [ctx.tenantId, type, used, count]
  );
  const last = Number(res.rows[0].current_value);
  return Array.from({ length: count }, (_, i) => formatGeneratedId({ type }, last - count + 1 + i));
}

/**
 * Atomically increments the tenant-scoped counter in `tenant_counters` within an active RLS transaction
 * and formats the ID matching `electron/database/idGenerator.cjs` and characterization tests.
 */
export async function generateNextIdInTx(params: GenerateIdParams): Promise<GeneratedIdResult> {
  const ctx = requireTenantContext();
  if (!ctx.tenantId) {
    throw new Error('[ID Gen] يتطلب توليد الأرقام التسلسلية وجود tenantId نشط.');
  }

  const counterKey = resolveCounterKey(params.type);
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
