import { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';
import { useEstimates } from '../context/EstimatesContext';
import { useWorkOrders } from '../context/WorkOrdersContext';
import { useInvoices } from '../context/InvoicesContext';
import { usePurchases } from '../context/PurchasesContext';
import { useLetters } from '../context/LettersContext';
import { useShippingOrders } from '../context/ShippingOrdersContext';
import { countUnseen, rememberSeen, type SeenIds } from './badgeSeen';
import { useSubscription } from '../context/SubscriptionContext';
import { useNewOffersCount } from '../views/PublicRequests/useNewOffersCount';

/** Lists load one by one after sign-in; wait before taking what is loaded as already seen. */
const SETTLE_MS = 4000;

const storageKey = (tenantId?: string | null, userId?: string) =>
  userId ? `shams_seen_ids:${tenantId || 'none'}:${userId}` : null;

function readSeen(key: string | null): SeenIds {
  if (!key) return {};
  try {
    const stored = localStorage.getItem(key);
    return stored ? JSON.parse(stored) : {};
  } catch {
    return {};
  }
}

/**
 * Sidebar counters: records added since the user last opened that page.
 * Tracks record ids per user, not dates: a document date has no time, so comparing it with the
 * visit time miscounted (an invoice dated today stayed "new" until 2 am in Libya).
 */
export function useBadgeCounters(activeTab: string) {
  const { currentUser, hasPermission } = useAuth();
  const { hasFeature } = useSubscription();
  const offersEnabled =
    Boolean(currentUser) && currentUser?.role !== 'super_admin' && hasFeature('purchases') && hasPermission('publicRequests', 'view');
  const newOffers = useNewOffersCount(offersEnabled, activeTab);
  const { estimates } = useEstimates();
  const { workOrders } = useWorkOrders();
  const { invoices } = useInvoices();
  const { purchaseInvoices } = usePurchases();
  const { letters } = useLetters();
  const { shippingOrders } = useShippingOrders();
  const key = storageKey(currentUser?.tenantId, currentUser?.id);

  const lists: Record<string, Array<{ id: string }>> = {
    estimates: estimates || [],
    workOrders: workOrders || [],
    purchases: purchaseInvoices || [],
    invoices: [...(invoices || []), ...(letters || []), ...(shippingOrders || [])],
  };

  const [seen, setSeen] = useState<{ key: string | null; ids: SeenIds }>(() => ({ key, ids: readSeen(key) }));
  const current = seen.key === key ? seen.ids : readSeen(key);
  const [settledKey, setSettledKey] = useState<string | null>(null);

  useEffect(() => {
    localStorage.removeItem('shams_last_seen');
    const timer = setTimeout(() => setSettledKey(key), SETTLE_MS);
    return () => clearTimeout(timer);
  }, [key]);

  useEffect(() => {
    setSeen((prev) => {
      const base = prev.key === key ? prev.ids : readSeen(key);
      const next = rememberSeen(base, lists, activeTab, settledKey === key);
      if (next === base && prev.key === key) return prev;
      if (key) localStorage.setItem(key, JSON.stringify(next));
      return { key, ids: next };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, settledKey, activeTab, estimates, workOrders, invoices, letters, shippingOrders, purchaseInvoices]);

  const getNewCount = (tabId: string): number => {
    if (tabId === 'publicRequests') return newOffers;
    if (activeTab === tabId) return 0;
    const list = lists[tabId];
    return list ? countUnseen(current, tabId, list) : 0;
  };

  return { getNewCount };
}
