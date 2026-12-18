import { useEffect, useState } from 'react';
import { fetchNewOffersCount } from '../../api/purchaseRequestApi';

const EVENT = 'duha:offers-seen';
const POLL_MS = 60_000;

/** Tells the sidebar counter to refresh after offers were opened or removed. */
export function notifyOffersSeen(): void {
  window.dispatchEvent(new Event(EVENT));
}

/** New offers (not opened yet) on the company's public purchase requests, refreshed every minute. */
export function useNewOffersCount(enabled: boolean, activeTab: string): number {
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!enabled) {
      setCount(0);
      return;
    }
    let alive = true;
    const refresh = () => {
      if (document.visibilityState === 'hidden') return;
      void fetchNewOffersCount().then((res) => {
        if (alive && res.success && res.data) setCount(res.data.count);
      });
    };
    refresh();
    const timer = window.setInterval(refresh, POLL_MS);
    window.addEventListener(EVENT, refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      alive = false;
      window.clearInterval(timer);
      window.removeEventListener(EVENT, refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [enabled, activeTab]);

  return count;
}
