import React, { useCallback, useEffect, useState } from 'react';
import * as XLSX from 'xlsx';
import { X, Printer, Download, RefreshCw, FileText, ArrowDownCircle, ArrowUpCircle } from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { usePrint } from '../../context/PrintContext';
import { formatCurrency } from '../../utils/formatters';
import { getPartyStatement, type PartyStatement } from '../../api/paymentsApi';
import type { PartyType, PaymentDirection } from '../../config/payments';
import { VoucherFormModal } from './VoucherFormModal';

export interface StatementModalProps {
  partyType: PartyType;
  partyId: string;
  partyName: string;
  onClose: () => void;
}

const fmtDate = (d: string | null | undefined) => (d ? new Date(d).toLocaleDateString('ar-LY') : '—');

/** Account statement (كشف حساب) for a customer or supplier over an optional date range. */
export const StatementModal: React.FC<StatementModalProps> = ({ partyType, partyId, partyName, onClose }) => {
  const { hasPermission } = useAuth();
  const toast = useToast();
  const { setPrintData } = usePrint();
  const canPrint = hasPermission('payments', 'print');
  const canCreate = hasPermission('payments', 'create');
  /** Receive from a customer / pay a supplier straight from the statement (spread over open invoices). */
  const [voucherDirection, setVoucherDirection] = useState<PaymentDirection | null>(null);
  const directions: PaymentDirection[] = partyType === 'customer' ? ['in'] : partyType === 'supplier' ? ['out'] : ['out', 'in'];

  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [statement, setStatement] = useState<PartyStatement | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async (range: { from?: string; to?: string }) => {
    setLoading(true);
    setError(null);
    const res = await getPartyStatement(partyType, partyId, range);
    setLoading(false);
    if (!res.success || !res.data) {
      setError(res.error || 'تعذر تحميل كشف الحساب');
      setStatement(null);
      return;
    }
    setStatement(res.data);
  }, [partyType, partyId]);

  useEffect(() => {
    void load({});
  }, [load]);

  const apply = () => {
    if (from && to && from > to) {
      toast.warning('تاريخ البداية بعد تاريخ النهاية');
      return;
    }
    void load({ from: from || undefined, to: to || undefined });
  };

  const exportExcel = () => {
    if (!statement) return;
    const headers = ['التاريخ', 'المرجع', 'البيان', 'مدين', 'دائن', 'الرصيد'];
    const rows: (string | number)[][] = [
      [statement.from || '', '', 'رصيد مرحّل', '', '', statement.broughtForward],
      ...statement.lines.map((l) => [l.date, l.ref, l.description, l.debit || '', l.credit || '', l.balance]),
      ['', '', 'الإجمالي', statement.totalDebit, statement.totalCredit, statement.closingBalance],
    ];
    const ws = XLSX.utils.aoa_to_sheet([[`كشف حساب: ${statement.partyName}`], headers, ...rows]);
    ws['!cols'] = [{ wch: 12 }, { wch: 24 }, { wch: 40 }, { wch: 14 }, { wch: 14 }, { wch: 14 }];
    const wb = XLSX.utils.book_new();
    wb.Workbook = { Views: [{ RTL: true }] };
    XLSX.utils.book_append_sheet(wb, ws, 'كشف حساب');
    const safeName = statement.partyName.replace(/[\\/:*?"<>|]+/g, '_').slice(0, 40);
    XLSX.writeFile(wb, `كشف_حساب_${safeName}_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  const print = () => {
    if (!statement) return;
    setPrintData({ type: 'STATEMENT', data: { statement } });
  };

  const partyLabel = partyType === 'customer' ? 'العميل' : partyType === 'supplier' ? 'المورد' : 'الحساب';
  const debitLabel =
    partyType === 'customer' ? 'فواتير (مدين)' : partyType === 'supplier' ? 'مشتريات (مدين)' : 'مصروف / صرف (مدين)';
  const creditLabel = partyType === 'account' ? 'مقبوض (دائن)' : 'دفعات (دائن)';
  const inputClass = 'p-2 border border-slate-300 rounded-lg outline-none focus:border-blue-500 text-sm';

  return (
    <div className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-50 flex items-center justify-center p-2 sm:p-4" dir="rtl">
      <div className="bg-white rounded-xl shadow-xl w-full max-w-5xl max-h-[94dvh] flex flex-col">
        <div className="p-4 border-b border-slate-200 flex justify-between items-center bg-slate-50 shrink-0">
          <h3 className="font-bold text-slate-800 text-lg flex items-center gap-2 min-w-0">
            <FileText className="w-5 h-5 text-indigo-600 shrink-0" />
            <span className="truncate">كشف حساب {partyLabel}: {partyName}</span>
          </h3>
          <button onClick={onClose} className="p-1.5 hover:bg-slate-200 rounded-lg transition-colors" aria-label="إغلاق">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-3 sm:p-4 border-b border-slate-100 flex flex-wrap items-end gap-3 shrink-0">
          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1">من تاريخ</label>
            <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={inputClass} />
          </div>
          <div>
            <label className="block text-xs font-bold text-slate-500 mb-1">إلى تاريخ</label>
            <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={inputClass} />
          </div>
          <button onClick={apply} className="min-h-[38px] px-4 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white font-bold text-sm flex items-center gap-1.5">
            <RefreshCw className="w-4 h-4" /> عرض
          </button>
          <div className="flex-1" />
          {canCreate &&
            directions.map((d) => (
              <button
                key={d}
                onClick={() => setVoucherDirection(d)}
                className={`min-h-[38px] px-4 rounded-lg text-white font-bold text-sm flex items-center gap-1.5 ${
                  d === 'in' ? 'bg-emerald-600 hover:bg-emerald-700' : 'bg-red-600 hover:bg-red-700'
                }`}
              >
                {d === 'in' ? <ArrowDownCircle className="w-4 h-4" /> : <ArrowUpCircle className="w-4 h-4" />}
                {d === 'in' ? 'قبض دفعة' : 'صرف دفعة'}
              </button>
            ))}
          <button onClick={exportExcel} disabled={!statement} className="min-h-[38px] px-4 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 font-bold text-sm flex items-center gap-1.5 disabled:opacity-50">
            <Download className="w-4 h-4" /> Excel
          </button>
          {canPrint && (
            <button onClick={print} disabled={!statement} className="min-h-[38px] px-4 rounded-lg bg-slate-100 hover:bg-blue-50 text-slate-700 font-bold text-sm flex items-center gap-1.5 disabled:opacity-50">
              <Printer className="w-4 h-4" /> طباعة
            </button>
          )}
        </div>

        <div className="overflow-auto flex-1">
          {loading ? (
            <div className="p-10 text-center text-slate-400">جارٍ التحميل…</div>
          ) : error ? (
            <div className="p-10 text-center text-red-600 font-bold">{error}</div>
          ) : statement ? (
            <>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 p-3 sm:p-4 text-center">
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-2">
                  <div className="text-[11px] font-bold text-slate-400">رصيد مرحّل</div>
                  <div className="font-bold tabular-nums" dir="ltr">{formatCurrency(statement.broughtForward)}</div>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-2">
                  <div className="text-[11px] font-bold text-slate-400">{debitLabel}</div>
                  <div className="font-bold tabular-nums" dir="ltr">{formatCurrency(statement.totalDebit)}</div>
                </div>
                <div className="bg-slate-50 border border-slate-200 rounded-lg p-2">
                  <div className="text-[11px] font-bold text-slate-400">{creditLabel}</div>
                  <div className="font-bold tabular-nums" dir="ltr">{formatCurrency(statement.totalCredit)}</div>
                </div>
                <div className="bg-indigo-50 border border-indigo-200 rounded-lg p-2">
                  <div className="text-[11px] font-bold text-indigo-500">الرصيد الختامي</div>
                  <div className="font-black text-indigo-700 tabular-nums" dir="ltr">{formatCurrency(statement.closingBalance)}</div>
                </div>
              </div>
              <ul className="md:hidden divide-y divide-slate-100 border-y border-slate-200 text-sm">
                <li className="py-3 flex items-center justify-between gap-3 bg-slate-50/60 px-1">
                  <span className="font-bold text-slate-600">رصيد مرحّل · {fmtDate(statement.from)}</span>
                  <span className="font-bold tabular-nums" dir="ltr">{formatCurrency(statement.broughtForward)}</span>
                </li>
                {statement.lines.map((line, i) => (
                  <li key={`${line.ref}-${i}`} className="py-3 px-1">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-slate-800">{line.description}</div>
                        <div className="mt-0.5 text-[11px] text-slate-400">
                          {fmtDate(line.date)} · <span className="font-mono break-all">{line.ref}</span>
                        </div>
                      </div>
                      <div className="text-end flex-shrink-0">
                        {line.debit ? (
                          <div className="tabular-nums text-slate-800" dir="ltr">+{formatCurrency(line.debit)}</div>
                        ) : null}
                        {line.credit ? (
                          <div className="tabular-nums text-emerald-700" dir="ltr">−{formatCurrency(line.credit)}</div>
                        ) : null}
                        <div className="text-[11px] font-bold text-slate-500">
                          الرصيد <span className="tabular-nums" dir="ltr">{formatCurrency(line.balance)}</span>
                        </div>
                      </div>
                    </div>
                  </li>
                ))}
                {statement.lines.length === 0 && <li className="py-8 text-center text-slate-400">لا توجد حركات في هذه الفترة.</li>}
              </ul>
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-start text-sm min-w-[640px]">
                  <thead className="bg-slate-50 text-slate-600 border-y border-slate-200">
                    <tr>
                      <th className="p-3 text-center w-28">التاريخ</th>
                      <th className="p-3 w-48">المرجع</th>
                      <th className="p-3">البيان</th>
                      <th className="p-3 text-center w-28">مدين</th>
                      <th className="p-3 text-center w-28">دائن</th>
                      <th className="p-3 text-center w-32">الرصيد</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-b border-slate-100 bg-slate-50/60">
                      <td className="p-3 text-center text-slate-500">{fmtDate(statement.from)}</td>
                      <td className="p-3">—</td>
                      <td className="p-3 font-bold text-slate-600">رصيد مرحّل</td>
                      <td className="p-3" />
                      <td className="p-3" />
                      <td className="p-3 text-center font-bold tabular-nums" dir="ltr">{formatCurrency(statement.broughtForward)}</td>
                    </tr>
                    {statement.lines.map((line, i) => (
                      <tr key={`${line.ref}-${i}`} className="border-b border-slate-100 hover:bg-slate-50">
                        <td className="p-3 text-center text-slate-500 whitespace-nowrap">{fmtDate(line.date)}</td>
                        <td className="p-3 font-mono text-xs break-all">{line.ref}</td>
                        <td className="p-3">{line.description}</td>
                        <td className="p-3 text-center tabular-nums text-slate-800" dir="ltr">{line.debit ? formatCurrency(line.debit) : ''}</td>
                        <td className="p-3 text-center tabular-nums text-emerald-700" dir="ltr">{line.credit ? formatCurrency(line.credit) : ''}</td>
                        <td className="p-3 text-center font-bold tabular-nums" dir="ltr">{formatCurrency(line.balance)}</td>
                      </tr>
                    ))}
                    {statement.lines.length === 0 && (
                      <tr>
                        <td colSpan={6} className="p-8 text-center text-slate-400">لا توجد حركات في هذه الفترة.</td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </>
          ) : null}
        </div>
      </div>
      {voucherDirection && (
        <VoucherFormModal
          initialDirection={voucherDirection}
          initialParty={{ type: partyType, id: partyId }}
          onClose={() => setVoucherDirection(null)}
          onSaved={() => {
            setVoucherDirection(null);
            void load({ from: from || undefined, to: to || undefined });
          }}
        />
      )}
    </div>
  );
};
