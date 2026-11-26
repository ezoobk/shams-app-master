import { useState, useEffect, useRef, useCallback } from 'react';
import { getCollection, bulkUpsert, bulkDelete, isAuthenticated, type ApiResult } from '../api/client';
import { useSubscription } from '../context/SubscriptionContext';

function resolveCollectionFeature(tableName: string): string | null {
  if (tableName.startsWith('hr_')) return 'hr';
  if (tableName === 'shipping_orders') return 'shipping';
  return null;
}

export function useDatabaseCollection<T extends { id?: string | number }>(
  tableName: string,
  initialValue: T[]
): [T[], (value: T[] | ((val: T[]) => T[])) => Promise<ApiResult>, boolean] {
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

  useEffect(() => { dataRef.current = data; }, [data]);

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
            // Persist defaults to database immediately so they are never lost on subsequent adds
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
            res.status === 403 && (res.code === 'FEATURE_NOT_IN_PLAN' || tableName === 'users');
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

    // Listen to authentication changes
    const handleAuthChange = (e: Event) => {
      const detail = (e as CustomEvent)?.detail;
      if (detail?.token) {
        loadData();
      } else {
        if (mounted) {
          setData(initialValueRef.current);
          dataRef.current = initialValueRef.current;
          setIsLoading(false);
        }
      }
    };
    window.addEventListener('shams-auth-changed', handleAuthChange);

    // Listen to real-time changes
    const handleDbChange = (e: Event) => {
      const customEvent = e as CustomEvent<string>;
      if (customEvent.detail === tableName) {
        // If this update was triggered by our own local mutation recently, ignore echo to prevent duplicate heavy loadData
        if (Date.now() - lastLocalMutationRef.current < 2500) {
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

  // ── Smart Diffing Update with Automatic Rollback on Failure ────────────────
  const updateData = useCallback(async (newData: T[] | ((val: T[]) => T[])): Promise<ApiResult> => {
    const currentData = dataRef.current;
    const nextState = typeof newData === 'function' ? newData(currentData) : newData;

    if (!isInitialized.current) {
      setData(nextState);
      dataRef.current = nextState;
      return { success: true };
    }

    // Fast-path reference check: identical array reference
    if (nextState === currentData) {
      return { success: true };
    }

    lastLocalMutationRef.current = Date.now();

    // Compute diff
    const oldMap = new Map(currentData.map(i => [i.id, i]));
    const nextMap = new Map(nextState.map(i => [i.id, i]));
    const toUpsert: T[] = [];
    const toDelete: (string | number)[] = [];

    for (const item of nextState) {
      if (!item.id) continue;
      const old = oldMap.get(item.id);
      // Fast reference check: if identical reference, object was untouched!
      if (old === item) continue;
      if (!old || JSON.stringify(old) !== JSON.stringify(item)) toUpsert.push(item);
    }
    for (const item of currentData) {
      if (item.id && !nextMap.has(item.id)) toDelete.push(item.id);
    }

    if (toUpsert.length === 0 && toDelete.length === 0) {
      setData(nextState);
      dataRef.current = nextState;
      return { success: true };
    }

    // Update UI optimistically
    setData(nextState);
    dataRef.current = nextState;

    try {
      let upsertRes: ApiResult = { success: true };
      let deleteRes: ApiResult = { success: true };

      if (toUpsert.length > 0) {
        upsertRes = await bulkUpsert(tableName, toUpsert);
      }
      if (toDelete.length > 0) {
        deleteRes = await bulkDelete(tableName, toDelete);
      }

      if (!upsertRes.success || !deleteRes.success) {
        const errorMsg = upsertRes.error || deleteRes.error || 'فشل الاتصال بقاعدة البيانات';
        console.error(`[useDatabaseCollection] Sync failed on "${tableName}":`, errorMsg);

        // التراجع الفوري عن التحديث التفاؤلي لحماية المستخدم من البيانات الوهمية
        setData(currentData);
        dataRef.current = currentData;

        window.dispatchEvent(new CustomEvent('shams-sync-failed', {
          detail: { table: tableName, error: errorMsg }
        }));

        return { success: false, error: errorMsg };
      }

      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('shams-db-committed', { detail: tableName }));
      }
      return { success: true };
    } catch (err: unknown) {
      setData(currentData);
      dataRef.current = currentData;
      const msg = err instanceof Error ? err.message : 'خطأ في الاتصال';
      return { success: false, error: msg };
    }
  }, [tableName]);

  return [data, updateData, isLoading];
}
