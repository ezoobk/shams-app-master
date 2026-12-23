import { useState, useEffect, useRef, useCallback } from 'react';
import { getObject, setObject, isAuthenticated, type ApiResult } from '../api/client';

export function useDatabaseObject<T>(
  keyName: string,
  initialValue: T
): [T, (value: T | ((val: T) => T)) => Promise<ApiResult>, boolean] {

  const [data, setData] = useState<T>(initialValue);
  const [isLoading, setIsLoading] = useState(true);
  const isInitialized = useRef(false);
  const dataRef = useRef<T>(initialValue);

  useEffect(() => { dataRef.current = data; }, [data]);

  // ── Initial Load & Real-time Listeners ─────────────────────────────────────
  useEffect(() => {
    let mounted = true;
    const loadData = async (attempt = 0) => {
      if (!isAuthenticated()) {
        if (mounted) setIsLoading(false);
        return;
      }

      try {
        const res = await getObject<T>(keyName);
        if (mounted && res.success) {
          if (res.data !== null && res.data !== undefined) {
            setData(res.data);
            dataRef.current = res.data;
          } else {
            // Key does not exist in store yet: use initialValue as intended default
            setData(initialValue);
            dataRef.current = initialValue;
          }
          setIsLoading(false);
          isInitialized.current = true;
        } else if (mounted && res.code === 'PERMISSION_DENIED') {
          // The page this belongs to is closed to this user: keep the defaults.
          setIsLoading(false);
          isInitialized.current = true;
        } else if (mounted) {
          const isRateLimited = res.status === 429 || (res.error && res.error.includes('429'));
          if ((isRateLimited || !res.success) && attempt < 2) {
            const delay = isRateLimited ? 1000 * (attempt + 1) : 600;
            console.warn(`[useDatabaseObject] Retrying load for "${keyName}" in ${delay}ms (attempt ${attempt + 1})...`);
            setTimeout(() => {
              if (mounted) loadData(attempt + 1);
            }, delay);
            return;
          }
          console.error(`[useDatabaseObject] Failed to load "${keyName}":`, res.error);
          setIsLoading(false);
          isInitialized.current = true;
        }
      } catch (err) {
        if (mounted) {
          if (attempt < 2) {
            setTimeout(() => {
              if (mounted) loadData(attempt + 1);
            }, 800);
            return;
          }
          console.error(`[useDatabaseObject] Unexpected error loading "${keyName}":`, err);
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
          setData(initialValue);
          dataRef.current = initialValue;
          setIsLoading(false);
        }
      }
    };
    window.addEventListener('shams-auth-changed', handleAuthChange);

    // Listen to real-time changes
    const handleDbChange = (e: Event) => {
      const customEvent = e as CustomEvent<string>;
      if (customEvent.detail === keyName) {
        loadData();
      }
    };
    window.addEventListener('shams-db-change', handleDbChange);

    return () => { 
      mounted = false; 
      window.removeEventListener('shams-auth-changed', handleAuthChange);
      window.removeEventListener('shams-db-change', handleDbChange);
    };
  }, [keyName]);

  // ── Update with Automatic Rollback on Failure ──────────────────────────────
  const updateData = useCallback(async (newData: T | ((val: T) => T)): Promise<ApiResult> => {
    const currentData = dataRef.current;
    const nextState = typeof newData === 'function' ? (newData as (v: T) => T)(currentData) : newData;

    // Update UI immediately (optimistic)
    setData(nextState);
    dataRef.current = nextState;

    if (!isInitialized.current) return { success: true };

    try {
      const res = await setObject(keyName, nextState);
      if (!res.success) {
        console.error(`[useDatabaseObject] Save failed on "${keyName}":`, res.error);
        // Rollback
        setData(currentData);
        dataRef.current = currentData;

        window.dispatchEvent(new CustomEvent('shams-sync-failed', {
          detail: { table: keyName, error: res.error || 'فشل حفظ الكائن' }
        }));
        return res;
      }
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('shams-db-committed', { detail: keyName }));
      }
      return { success: true };
    } catch (err: unknown) {
      setData(currentData);
      dataRef.current = currentData;
      const msg = err instanceof Error ? err.message : 'خطأ في الاتصال';
      return { success: false, error: msg };
    }
  }, [keyName]);

  return [data, updateData, isLoading];
}
