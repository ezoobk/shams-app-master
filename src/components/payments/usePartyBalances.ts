import { useCallback, useEffect, useState } from 'react';
import { listPartyBalances, type PartyBalance } from '../../api/paymentsApi';
import type { PartyType } from '../../config/payments';

/**
 * Current balances per customer/supplier id from the payments ledger. Parties without any invoice or
 * payment are missing from the map; callers fall back to their opening balance. Reloads after any
 * payment change and whenever `refreshKey` changes (e.g. the party list was edited).
 */
export function usePartyBalances(partyType: PartyType, enabled: boolean, refreshKey?: unknown) {
  const [balances, setBalances] = useState<Map<string, PartyBalance>>(new Map());
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reload = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    const res = await listPartyBalances(partyType);
    setLoading(false);
    if (!res.success) {
      setError(res.error || 'تعذر تحميل الأرصدة');
      return;
    }
    setError(null);
    setBalances(new Map((res.data ?? []).map((b) => [b.partyId, b])));
  }, [enabled, partyType]);

  useEffect(() => {
    void reload();
  }, [reload, refreshKey]);

  useEffect(() => {
    if (!enabled) return;
    const onChange = () => void reload();
    window.addEventListener('shams-payments-change', onChange);
    return () => window.removeEventListener('shams-payments-change', onChange);
  }, [enabled, reload]);

  return { balances, loading, error, reload };
}
