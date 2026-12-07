import React, { useEffect, useMemo, useState } from 'react';
import { Wallet } from 'lucide-react';
import { formatCurrency } from '../../../utils/formatters';
import { useAuth } from '../../../context/AuthContext';
import type { ResponsiveViewMode } from '../../../hooks/useResponsiveViewMode';
import { listPartyBalances, type AgingBuckets, type PartyBalance } from '../../../api/paymentsApi';
import type { PartyType } from '../../../config/payments';
import { StatementModal } from '../../../components/payments';

interface PartyBalancesSectionProps {
  partyType: PartyType;
  /** Balances are computed as of this date (YYYY-MM-DD); empty means today. */
  asOf?: string;
  viewMode: ResponsiveViewMode;
}

const BUCKETS: Array<{ key: keyof AgingBuckets; label: string; color: string }> = [
  { key: 'current', label: '0–30 يوم', color: 'text-emerald-700 bg-emerald-50 border-emerald-200' },
  { key: 'days31to60', label: '31–60 يوم', color: 'text-amber-700 bg-amber-50 border-amber-200' },
  { key: 'days61to90', label: '61–90 يوم', color: 'text-orange-700 bg-orange-50 border-orange-200' },
  { key: 'over90', label: 'أكثر من 90 يوم', color: 'text-red-700 bg-red-50 border-red-200' },
];

/** Receivables aging (customers) or payables (suppliers) from the payments ledger. */
export const PartyBalancesSection: React.FC<PartyBalancesSectionProps> = ({ partyType, asOf, viewMode }) => {
  const { hasPermission } = useAuth();
  const allowed = hasPermission('payments', 'view');
  const [rows, setRows] = useState<PartyBalance[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [statementFor, setStatementFor] = useState<PartyBalance | null>(null);

  useEffect(() => {
    if (!allowed) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    void listPartyBalances(partyType, asOf || undefined).then((res) => {
      if (cancelled) return;
      setLoading(false);
      if (!res.success) {
        setError(res.error || 'تعذر تحميل الأرصدة');
        setRows([]);
        return;
      }
      setRows(res.data ?? []);
    });
    return () => {
      cancelled = true;
    };
  }, [allowed, partyType, asOf]);

  const totals = useMemo(() => {
    const t: AgingBuckets & { balance: number } = { current: 0, days31to60: 0, days61to90: 0, over90: 0, balance: 0 };
    for (const r of rows) {
      t.balance += r.balance;
      for (const b of BUCKETS) t[b.key] += r.aging[b.key];
    }
    return t;
  }, [rows]);

  if (!allowed) return null;
  const isCustomer = partyType === 'customer';
  const open = rows.filter((r) => Math.abs(r.balance) > 0.0005);

  return (
    <div className="bg-white rounded-2xl border border-slate-200 p-5 shadow-xs">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
        <div>
          <h3 className="font-black text-slate-900 text-base flex items-center gap-2">
            <Wallet className="w-4 h-4 text-indigo-600" />
            {isCustomer ? 'أعمار ديون العملاء' : 'أرصدة الموردين المستحقة'}
          </h3>
          <p className="text-xs text-slate-500">
            {isCustomer ? 'المتبقي على الفواتير النهائية بعد الدفعات' : 'المتبقي لفواتير المشتريات المكتملة بعد السداد'}
            {asOf ? ` حتى ${new Date(asOf).toLocaleDateString('ar-LY')}` : ''}
          </p>
        </div>
        <div className="text-sm font-black text-indigo-700 tabular-nums" dir="ltr">
          {formatCurrency(totals.balance)}
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-4">
        {BUCKETS.map((b) => (
          <div key={b.key} className={`rounded-xl border p-3 text-center ${b.color}`}>
            <div className="text-[11px] font-bold opacity-80">{b.label}</div>
            <div className="font-black tabular-nums" dir="ltr">{formatCurrency(totals[b.key])}</div>
          </div>
        ))}
      </div>

      {loading ? (
        <div className="p-6 text-center text-slate-400 text-sm">جارٍ التحميل…</div>
      ) : error ? (
        <div className="p-6 text-center text-red-600 text-sm font-bold">{error}</div>
      ) : open.length === 0 ? (
        <div className="p-6 text-center text-slate-400 text-sm">لا توجد أرصدة مفتوحة.</div>
      ) : viewMode === 'cards' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {open.map((r) => (
            <button
              key={r.partyId}
              onClick={() => setStatementFor(r)}
              className="text-start bg-slate-50 hover:bg-indigo-50 border border-slate-200 rounded-xl p-3 transition-colors"
            >
              <div className="flex justify-between gap-2 mb-2">
                <span className="font-bold text-slate-800 break-words">{r.partyName}</span>
                <span className="font-black text-indigo-700 tabular-nums" dir="ltr">{formatCurrency(r.balance)}</span>
              </div>
              <div className="grid grid-cols-4 gap-1 text-center text-[10px]">
                {BUCKETS.map((b) => (
                  <div key={b.key}>
                    <div className="text-slate-400 font-bold">{b.label}</div>
                    <div className="font-bold tabular-nums" dir="ltr">{r.aging[b.key] ? formatCurrency(r.aging[b.key]) : '—'}</div>
                  </div>
                ))}
              </div>
            </button>
          ))}
        </div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-start text-sm min-w-[720px]">
            <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
              <tr>
                <th className="p-3">{isCustomer ? 'العميل' : 'المورد'}</th>
                <th className="p-3 text-center">{isCustomer ? 'المفوتر' : 'المشتريات'}</th>
                <th className="p-3 text-center">المدفوع</th>
                {BUCKETS.map((b) => (
                  <th key={b.key} className="p-3 text-center whitespace-nowrap">{b.label}</th>
                ))}
                <th className="p-3 text-center">الرصيد</th>
              </tr>
            </thead>
            <tbody>
              {open.map((r) => (
                <tr
                  key={r.partyId}
                  className="border-b border-slate-100 hover:bg-indigo-50/40 cursor-pointer"
                  onClick={() => setStatementFor(r)}
                  title="عرض كشف الحساب"
                >
                  <td className="p-3 font-bold text-slate-800">{r.partyName}</td>
                  <td className="p-3 text-center tabular-nums" dir="ltr">{formatCurrency(r.invoiced + r.openingBalance)}</td>
                  <td className="p-3 text-center tabular-nums text-emerald-700" dir="ltr">{formatCurrency(r.paid)}</td>
                  {BUCKETS.map((b) => (
                    <td key={b.key} className="p-3 text-center tabular-nums" dir="ltr">
                      {r.aging[b.key] ? formatCurrency(r.aging[b.key]) : '—'}
                    </td>
                  ))}
                  <td className="p-3 text-center font-black text-indigo-700 tabular-nums" dir="ltr">{formatCurrency(r.balance)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {statementFor && (
        <StatementModal
          partyType={partyType}
          partyId={statementFor.partyId}
          partyName={statementFor.partyName}
          onClose={() => setStatementFor(null)}
        />
      )}
    </div>
  );
};
