import { useState, useEffect, useRef, useCallback } from 'react';
import { getCollection, bulkUpsert, bulkDelete, isAuthenticated, type ApiResult } from '../api/client';
import { withPartyLink } from '../config/partyLinks';
import { useSubscription } from '../context/SubscriptionContext';
import { resolveTableFeature } from '../config/featureMap';

export interface CollectionUpdateOptions {
  optimistic?: boolean;
}

export type CollectionSetter<T> = (
  value: T[] | ((val: T[]) => T[]),
  options?: CollectionUpdateOptions
) => Promise<ApiResult>;

export interface ExecuteCollectionMutationParams<T extends { id?: string | number }> {
  tableName: string;
  currentData: T[];
  nextState: T[];
  optimistic?: boolean;
  commitLocalState: (data: T[]) => void;
  upsertFn?: (table: string, items: T[]) => Promise<ApiResult>;
  deleteFn?: (table: string, ids: (string | number)[]) => Promise<ApiResult>;
  onSyncFailed?: (error: string) => void;
  onSyncCommitted?: () => void;
}

/**
 * Diffs and persists a collection mutation with optional optimistic UI update (default `true`).
 * When `optimistic: false`, local state is committed ONLY after server confirmation.
 */
export async function executeCollectionMutation<T extends { id?: string | number }>({
  tableName,
  currentData,
  nextState,
  optimistic = true,
  commitLocalState,
  upsertFn = bulkUpsert,
  deleteFn = bulkDelete,
  onSyncFailed,
  onSyncCommitted,
}: ExecuteCollectionMutationParams<T>): Promise<ApiResult> {
  if (nextState === currentData) {
    return { success: true };
  }

  const oldMap = new Map(currentData.map((i) => [i.id, i]));
  const nextMap = new Map(nextState.map((i) => [i.id, i]));
  const toUpsert: T[] = [];
  const toDelete: (string | number)[] = [];

  for (const item of nextState) {
    if (!item.id) continue;
    const old = oldMap.get(item.id);
    if (old === item) continue;
    if (!old || JSON.stringify(old) !== JSON.stringify(item)) toUpsert.push(item);
  }
  for (const item of currentData) {
    if (item.id && !nextMap.has(item.id)) toDelete.push(item.id);
  }

  if (toUpsert.length === 0 && toDelete.length === 0) {
    commitLocalState(nextState);
    return { success: true };
  }

  if (optimistic) {
    commitLocalState(nextState);
  }

  try {
    const upsertRes: ApiResult = toUpsert.length > 0 ? await upsertFn(tableName, toUpsert) : { success: true };
    const deleteRes: ApiResult = toDelete.length > 0 ? await deleteFn(tableName, toDelete) : { success: true };

    if (!upsertRes.success || !deleteRes.success) {
      const errorMsg = upsertRes.error || deleteRes.error || 'فشل الاتصال بقاعدة البيانات';
      console.error(`[useDatabaseCollection] Sync failed on "${tableName}":`, errorMsg);
      if (optimistic) {
        commitLocalState(currentData);
      }
      onSyncFailed?.(errorMsg);
      return {
        success: false,
        error: errorMsg,
        status: upsertRes.status || deleteRes.status,
        code: upsertRes.code || deleteRes.code,
      };
    }

    if (!optimistic) {
      commitLocalState(
        tableName === 'purchase_invoices' ? nextState.map((item) => withPartyLink('supplier', item, upsertRes)) : nextState
      );
    }
    onSyncCommitted?.();
    return upsertRes.data === undefined ? { success: true } : { success: true, data: upsertRes.data };
  } catch (err: unknown) {
    if (optimistic) {
      commitLocalState(currentData);
    }
    const msg = err instanceof Error ? err.message : 'خطأ في الاتصال';
    return { success: false, error: msg };
  }
}

function resolveCollectionFeature(tableName: string): string | null {
  return resolveTableFeature(tableName);
}

export function useDatabaseCollection<T extends { id?: string | number }>(
  tableName: string,
  initialValue: T[]
): [T[], CollectionSetter<T>, boolean] {
  const { isLoading: subLoading, hasFeature } = useSubscription();
  const requiredFeature = resolveCollectionFeature(tableName);
  const featureAllowed = !requiredFeature || (!subLoading && hasFeature(requiredFeature));

  const [data, setData] = useState<T[]>(initialValue);
  const [isLoading, setIsLoading] = useState(true);
  const isInitialized = useRef(false);
  const initialValueRef = useRef<T[]>(initialValue);
  initialValueRef.current = initialValue;
  const dataRef = useRef<T[]>(initialValue);
  const lastLocalMutationRef = useRef<number>(0);
  const inFlightMutationsRef = useRef<number>(0);

  useEffect(() => {
    dataRef.current = data;
  }, [data]);

  // ── Initial Load & Real-time Listeners ─────────────────────────────────────
  useEffect(() => {
    let mounted = true;
    if (!featureAllowed) {
      setData(initialValueRef.current);
      dataRef.current = initialValueRef.current;
      setIsLoading(false);
      isInitialized.current = true;
      return () => {
        mounted = false;
      };
    }

    const loadData = async (attempt = 0) => {
      if (!isAuthenticated()) {
        if (mounted) setIsLoading(false);
        return;
      }

      try {
        const res = await getCollection<T>(tableName);
        if (mounted && res.success && res.data) {
          if (res.data.length === 0 && initialValueRef.current && initialValueRef.current.length > 0) {
            bulkUpsert(tableName, initialValueRef.current).catch((err) => {
              console.error(`[useDatabaseCollection] Failed to seed initialValue for "${tableName}":`, err);
            });
            setData(initialValueRef.current);
            dataRef.current = initialValueRef.current;
          } else {
            setData(res.data);
            dataRef.current = res.data;
          }
          setIsLoading(false);
          isInitialized.current = true;
        } else if (mounted) {
          const isPlanGatedOrForbidden =
            res.status === 403 && (res.code === 'FEATURE_NOT_IN_PLAN' || res.code === 'PERMISSION_DENIED' || tableName === 'users');
          if (isPlanGatedOrForbidden) {
            setData(initialValueRef.current);
            dataRef.current = initialValueRef.current;
            setIsLoading(false);
            isInitialized.current = true;
            return;
          }
          const isRateLimited = res.status === 429 || (res.error && res.error.includes('429'));
          if ((isRateLimited || !res.success) && attempt < 2) {
            const delay = isRateLimited ? 1000 * (attempt + 1) : 600;
            console.warn(`[useDatabaseCollection] Retrying load for "${tableName}" in ${delay}ms (attempt ${attempt + 1})...`);
            setTimeout(() => {
              if (mounted) loadData(attempt + 1);
            }, delay);
            return;
          }
          console.error(`[useDatabaseCollection] Failed to load "${tableName}":`, res.error);
          setIsLoading(false);
          isInitialized.current = true;
          if (isRateLimited && typeof window !== 'undefined') {
            window.dispatchEvent(
              new CustomEvent('shams-sync-failed', {
                detail: { error: `تم تجاوز معدل الطلبات أثناء تحميل جدول ${tableName}. جاري إعادة المحاولة...` },
              })
            );
          }
        }
      } catch (err) {
        if (mounted) {
          if (attempt < 2) {
            setTimeout(() => {
              if (mounted) loadData(attempt + 1);
            }, 800);
            return;
          }
          console.error(`[useDatabaseCollection] Unexpected error loading "${tableName}":`, err);
          setIsLoading(false);
          isInitialized.current = true;
        }
      }
    };

    loadData();

    const handleAuthChange = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (detail?.token) {
        loadData();
      } else if (mounted) {
        setData(initialValueRef.current);
        dataRef.current = initialValueRef.current;
        setIsLoading(false);
      }
    };
    window.addEventListener('shams-auth-changed', handleAuthChange);

    const handleDbChange = (e: Event) => {
      const customEvent = e as CustomEvent<string>;
      if (customEvent.detail === tableName) {
        // Ignore SSE echo while a mutation is in flight or immediately after our own mutation
        if (inFlightMutationsRef.current > 0 || Date.now() - lastLocalMutationRef.current < 2500) {
          return;
        }
        loadData();
      }
    };
    window.addEventListener('shams-db-change', handleDbChange);

    return () => {
      mounted = false;
      window.removeEventListener('shams-auth-changed', handleAuthChange);
      window.removeEventListener('shams-db-change', handleDbChange);
    };
  }, [tableName, featureAllowed]);

  const commitLocalState = useCallback((next: T[]) => {
    setData(next);
    dataRef.current = next;
  }, []);

  // ── Smart Diffing Update with Optional Optimistic Mode & Rollback ───────────
  const updateData = useCallback<CollectionSetter<T>>(
    async (newData, options) => {
      const currentData = dataRef.current;
      const nextState = typeof newData === 'function' ? newData(currentData) : newData;

      if (!isInitialized.current) {
        commitLocalState(nextState);
        return { success: true };
      }

      inFlightMutationsRef.current += 1;
      lastLocalMutationRef.current = Date.now();
      try {
        return await executeCollectionMutation({
          tableName,
          currentData,
          nextState,
          optimistic: options?.optimistic,
          commitLocalState,
          onSyncFailed: (errorMsg) => {
            if (typeof window !== 'undefined') {
              window.dispatchEvent(
                new CustomEvent('shams-sync-failed', {
                  detail: { table: tableName, error: errorMsg },
                })
              );
            }
          },
          onSyncCommitted: () => {
            if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('shams-db-committed', { detail: tableName }));
            }
          },
        });
      } finally {
        inFlightMutationsRef.current = Math.max(0, inFlightMutationsRef.current - 1);
        lastLocalMutationRef.current = Date.now();
      }
    },
    [tableName, commitLocalState]
  );

  return [data, updateData, isLoading];
}
