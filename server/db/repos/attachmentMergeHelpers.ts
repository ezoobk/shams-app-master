import { txQuery } from '../tenantContext';
import type { ApiRecord } from './collectionMappings';

/**
 * Restores omitted heavy attachment payloads/storage refs for `estimates` when list-trimmed items are saved back.
 */
export async function mergeMissingEstimateAttachments(id: string, incoming: unknown): Promise<unknown> {
  if (
    !Array.isArray(incoming) ||
    !incoming.some(
      (a) => typeof a === 'object' && a !== null && (a as ApiRecord).hasData && !(a as ApiRecord).data
    )
  ) {
    return incoming;
  }

  const cleanId = String(id).replace(/\.0$/, '');
  const existingRes = await txQuery<{ attachments: unknown }>(
    'SELECT attachments FROM public.estimates WHERE id = $1 OR id = $2 LIMIT 1',
    [cleanId, `${cleanId}.0`]
  );
  const existing = existingRes.rowCount && Array.isArray(existingRes.rows[0]?.attachments)
    ? existingRes.rows[0].attachments
    : null;
  if (!existing) return incoming;

  const byName = new Map<string, ApiRecord>();
  for (const a of existing) {
    if (typeof a === 'object' && a !== null && typeof (a as ApiRecord).name === 'string') {
      byName.set((a as ApiRecord).name as string, a as ApiRecord);
    }
  }
  return incoming.map((a) => {
    if (typeof a === 'object' && a !== null && (a as ApiRecord).hasData && !(a as ApiRecord).data) {
      const match = byName.get(String((a as ApiRecord).name ?? ''));
      if (match) return match;
    }
    return a;
  });
}

/**
 * Restores omitted item attachment payloads/storage refs for `work_orders` when list-trimmed items are updated.
 */
export async function mergeMissingWorkOrderAttachments(
  id: string,
  incomingItems: unknown
): Promise<unknown> {
  if (!Array.isArray(incomingItems)) return incomingItems;
  const needsMerge = incomingItems.some(
    (it) =>
      typeof it === 'object' &&
      it !== null &&
      Array.isArray((it as ApiRecord).attachments) &&
      ((it as ApiRecord).attachments as unknown[]).some(
        (a) => typeof a === 'object' && a !== null && (a as ApiRecord).hasData && !(a as ApiRecord).data
      )
  );
  if (!needsMerge) return incomingItems;

  const existingRes = await txQuery<{ items: unknown }>(
    'SELECT items FROM public.work_orders WHERE id = $1 LIMIT 1',
    [String(id)]
  );
  const existingItems = existingRes.rowCount && Array.isArray(existingRes.rows[0]?.items)
    ? existingRes.rows[0].items
    : [];
  if (existingItems.length === 0) return incomingItems;

  const byItemKey = new Map<string, ApiRecord>();
  for (const it of existingItems) {
    if (typeof it === 'object' && it !== null) {
      const rec = it as ApiRecord;
      const key = String(rec.serialNumber ?? rec.id ?? '');
      if (key) byItemKey.set(key, rec);
    }
  }

  return incomingItems.map((it) => {
    if (typeof it !== 'object' || it === null) return it;
    const rec = it as ApiRecord;
    if (!Array.isArray(rec.attachments)) return it;
    const match = byItemKey.get(String(rec.serialNumber ?? rec.id ?? ''));
    if (!match || !Array.isArray(match.attachments)) return it;

    const byAttName = new Map<string, ApiRecord>();
    for (const att of match.attachments) {
      if (typeof att === 'object' && att !== null && typeof (att as ApiRecord).name === 'string') {
        byAttName.set((att as ApiRecord).name as string, att as ApiRecord);
      }
    }
    const mergedAtts = rec.attachments.map((att) => {
      if (typeof att === 'object' && att !== null && (att as ApiRecord).hasData && !(att as ApiRecord).data) {
        return byAttName.get(String((att as ApiRecord).name ?? '')) ?? att;
      }
      return att;
    });
    return { ...rec, attachments: mergedAtts };
  });
}
