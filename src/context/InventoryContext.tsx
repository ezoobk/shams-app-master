import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { fetchInventoryState } from '../api/inventoryApi';
import { normalizeMaterialId as normalizeId } from '../config/compositeMaterials';
import { activeWarehouses, availableQty, stockIn, stockMap, type InventoryState, type StockItem } from '../config/inventory';
import { canSeeStockQuantities } from '../config/tablePermissions';
import { useAuth } from './AuthContext';
import { useMaterials } from './MaterialsContext';
import { useSubscription } from './SubscriptionContext';

interface InventoryContextValue {
  /** Stock is in the plan, switched on, and this user may see quantities. */
  enabled: boolean;
  state: InventoryState | null;
  loading: boolean;
  error: string | null;
  refresh: () => Promise<void>;
  itemOf: (materialId: unknown) => StockItem | undefined;
  /** More than one warehouse is in use, so a page says which. */
  severalWarehouses: boolean;
  /** What can be sold or used now, in one warehouse or in all; a composite counts its scarcest tracked part. Null when stock does not follow it. */
  availableOf: (materialId: unknown, warehouseId?: string | null) => number | null;
}

const EMPTY: InventoryContextValue = {
  enabled: false,
  state: null,
  loading: false,
  error: null,
  refresh: async () => undefined,
  itemOf: () => undefined,
  severalWarehouses: false,
  availableOf: () => null,
};

const InventoryContext = createContext<InventoryContextValue>(EMPTY);

export const InventoryProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const { currentUser } = useAuth();
  const { hasFeature, isLoading: planLoading } = useSubscription();
  const { masterMaterials } = useMaterials();
  const allowed = !planLoading && hasFeature('inventory') && canSeeStockQuantities(currentUser);
  const [state, setState] = useState<InventoryState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const latest = useRef(0);
  /** The connection was lost, so changes made meanwhile were not announced. */
  const missed = useRef(false);

  const refresh = useCallback(async () => {
    const turn = ++latest.current;
    setLoading(true);
    const res = await fetchInventoryState();
    // An answer that started before a newer one would bring old quantities back.
    if (turn !== latest.current) return;
    setLoading(false);
    if (res.success && res.data) {
      setState(res.data);
      setError(null);
    } else {
      setError(res.error || 'تعذر تحميل المخزون.');
    }
  }, []);

  useEffect(() => {
    if (!allowed) {
      latest.current += 1;
      setState(null);
      return;
    }
    void refresh();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const onChange = (e: Event) => {
      if ((e as CustomEvent<string>).detail !== 'inventory') return;
      // Several documents saved together announce themselves one by one.
      clearTimeout(timer);
      timer = setTimeout(() => void refresh(), 150);
    };
    const onStatus = (e: Event) => {
      if ((e as CustomEvent<{ online: boolean }>).detail?.online && missed.current) void refresh();
      missed.current = !(e as CustomEvent<{ online: boolean }>).detail?.online;
    };
    window.addEventListener('shams-db-change', onChange);
    window.addEventListener('shams-connection-status', onStatus);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('shams-db-change', onChange);
      window.removeEventListener('shams-connection-status', onStatus);
    };
  }, [allowed, refresh]);

  const value = useMemo<InventoryContextValue>(() => {
    const items = stockMap(state?.items ?? []);
    const enabled = allowed && !!state?.enabled;
    const inWarehouse = new Map<string, typeof items>();
    const itemsIn = (id?: string | null) => {
      if (!id) return items;
      const known = inWarehouse.get(id) ?? stockMap(stockIn(state?.items ?? [], id));
      inWarehouse.set(id, known);
      return known;
    };
    return {
      enabled,
      state: allowed ? state : null,
      loading,
      error,
      refresh,
      itemOf: (id) => (enabled ? items.get(normalizeId(id)) : undefined),
      severalWarehouses: enabled && activeWarehouses(state).length > 1,
      availableOf: (id, warehouseId) => (enabled ? availableQty(id, masterMaterials, itemsIn(warehouseId)) : null),
    };
  }, [allowed, state, loading, error, refresh, masterMaterials]);

  return <InventoryContext.Provider value={value}>{children}</InventoryContext.Provider>;
};

export const useInventory = (): InventoryContextValue => useContext(InventoryContext);
