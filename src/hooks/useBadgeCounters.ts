import { useState, useEffect } from 'react';
import { useEstimates } from '../context/EstimatesContext';
import { useWorkOrders } from '../context/WorkOrdersContext';
import { useInvoices } from '../context/InvoicesContext';
import { usePurchases } from '../context/PurchasesContext';
import { useLetters } from '../context/LettersContext';
import { useShippingOrders } from '../context/ShippingOrdersContext';

export function useBadgeCounters(activeTab: string) {
  const { estimates } = useEstimates();
  const { workOrders } = useWorkOrders();
  const { invoices } = useInvoices();
  const { purchaseInvoices } = usePurchases();
  const { letters } = useLetters();
  const { shippingOrders } = useShippingOrders();

  const [lastSeen, setLastSeen] = useState<Record<string, number>>(() => {
    try {
      const stored = localStorage.getItem('shams_last_seen');
      return stored ? JSON.parse(stored) : {};
    } catch {
      return {};
    }
  });

  useEffect(() => {
    setLastSeen((prev) => {
      const updated = { ...prev, [activeTab]: Date.now() };
      localStorage.setItem('shams_last_seen', JSON.stringify(updated));
      return updated;
    });
  }, [activeTab, estimates, workOrders, invoices, letters, shippingOrders, purchaseInvoices]);

  const getNewCount = (tabId: string): number => {
    if (activeTab === tabId) return 0;
    const timestamp = lastSeen[tabId] || 0;
    const isNew = (item: { date?: string; lastUpdated?: string }) =>
      new Date(item.date || item.lastUpdated || 0).getTime() > timestamp;

    if (tabId === 'estimates') return (estimates || []).filter(isNew).length;
    if (tabId === 'workOrders') return (workOrders || []).filter(isNew).length;
    if (tabId === 'purchases') return (purchaseInvoices || []).filter(isNew).length;
    if (tabId === 'invoices') {
      return (
        (invoices || []).filter(isNew).length +
        (letters || []).filter(isNew).length +
        (shippingOrders || []).filter(isNew).length
      );
    }
    return 0;
  };

  return { getNewCount };
}
