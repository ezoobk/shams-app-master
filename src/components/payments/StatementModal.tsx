import React, { useCallback, useEffect, useState } from 'react';
import * as XLSX from 'xlsx';
import { Printer, Download, RefreshCw, FileText, ArrowDownCircle, ArrowUpCircle } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { Field, Input } from '../ui/Field';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { usePrint } from '../../context/PrintContext';
import { formatCurrency } from '../../utils/formatters';
import { getPartyStatement, type PartyStatement } from '../../api/paymentsApi';
import type { PartyType, PaymentDirection } from '../../config/payments';
import { VoucherFormModal } from './VoucherFormModal';
import { localDateISO } from '../../utils/localDate';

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
  const directions: PaymentDirection[] =
    partyType === 'customer' ? ['in'] : partyType === 'supplier' ? ['out'] : ['out', 'in'];

  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');
  const [statement, setStatement] = useState<PartyStatement | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (range: { from?: string; to?: string }) => {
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
    },
    [partyType, partyId],
  );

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
    XLSX.writeFile(wb, `كشف_حساب_${safeName}_${localDateISO()}.xlsx`);
  };

  const print = () => {
    if (!statement) return;
    setPrintData({ type: 'STATEMENT', data: { statement } });
  };

  const partyLabel = partyType === 'customer' ? 'العميل' : partyType === 'supplier' ? 'المورد' : 'الحساب';
  const debitLabel =
    partyType === 'customer' ? 'فواتير (مدين)' : partyType === 'supplier' ? 'مشتريات (مدين)' : 'مصروف / صرف (مدين)';
  const creditLabel = partyType === 'account' ? 'مقبوض (دائن)' : 'دفعات (دائن)';
  return (
    <>
      <Modal
        isOpen
        onClose={onClose}
        size="full"
        title={
          <span className="flex items-center gap-2 min-w-0">
            <FileText className="w-5 h-5 text-brand-ink shrink-0" aria-hidden="true" />
            <span className="truncate">
              كشف حساب {partyLabel}: {partyName}
            </span>
          </span>
        }
      >
        <div className="space-y-4">
          <div className="sm:sticky sm:-top-4 sm:z-10 -mx-5 -mt-4 px-5 py-3 bg-surface-card border-b border-border-subtle flex flex-wrap items-end gap-3">
            <Field label="من تاريخ">
              {({ id }) => <Input id={id} type="date" value={from} onChange={(e) => setFrom(e.target.value)} />}
            </Field>
            <Field label="إلى تاريخ">
              {({ id }) => <Input id={id} type="date" value={to} onChange={(e) => setTo(e.target.value)} />}
            </Field>
            <Button variant="secondary" icon={RefreshCw} onClick={apply}>
              عرض
            </Button>
            <div className="flex-1" />
            <div className="flex flex-wrap items-center gap-2">
              {canCreate &&
                directions.map((d) => (
                  <Button
                    key={d}
                    variant={d === 'in' ? 'primary' : 'danger'}
                    icon={d === 'in' ? ArrowDownCircle : ArrowUpCircle}
                    onClick={() => setVoucherDirection(d)}
                  >
                    {d === 'in' ? 'قبض دفعة' : 'صرف دفعة'}
                  </Button>
                ))}
              <Button variant="secondary" icon={Download} onClick={exportExcel} disabled={!statement}>
                Excel
              </Button>
              {canPrint && (
                <Button variant="secondary" icon={Printer} onClick={print} disabled={!statement}>
                  طباعة
                </Button>
              )}
            </div>
          </div>

          {loading ? (
            <p role="status" className="p-10 text-center text-ink-muted">
              جارٍ التحميل…
            </p>
          ) : error ? (
            <p role="alert" className="p-10 text-center text-danger-ink font-bold">
              {error}
            </p>
          ) : statement ? (
            <>
              <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                <div className="bg-surface-muted rounded-control p-2.5">
                  <dt className="text-xs text-ink-muted">رصيد مرحّل</dt>
                  <dd className="font-bold tabular-nums text-ink">{formatCurrency(statement.broughtForward)}</dd>
                </div>
                <div className="bg-surface-muted rounded-control p-2.5">
                  <dt className="text-xs text-ink-muted">{debitLabel}</dt>
                  <dd className="font-bold tabular-nums text-ink">{formatCurrency(statement.totalDebit)}</dd>
                </div>
                <div className="bg-surface-muted rounded-control p-2.5">
                  <dt className="text-xs text-ink-muted">{creditLabel}</dt>
                  <dd className="font-bold tabular-nums text-ink">{formatCurrency(statement.totalCredit)}</dd>
                </div>
                <div className="bg-brand-soft rounded-control p-2.5">
                  <dt className="text-xs text-brand-ink">الرصيد الختامي</dt>
                  <dd className="font-bold text-brand-ink tabular-nums">{formatCurrency(statement.closingBalance)}</dd>
                </div>
              </dl>

              <ul className="md:hidden divide-y divide-border-subtle border border-border-subtle rounded-control text-sm">
                <li className="py-3 px-3 flex items-center justify-between gap-3 bg-surface-muted">
                  <span className="font-bold text-ink-muted">رصيد مرحّل · {fmtDate(statement.from)}</span>
                  <span className="font-bold tabular-nums">{formatCurrency(statement.broughtForward)}</span>
                </li>
                {statement.lines.map((line, i) => (
                  <li key={`${line.ref}-${i}`} className="py-3 px-3">
                    <div className="flex items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-ink">{line.description}</p>
                        <p className="mt-0.5 text-xs text-ink-muted">
                          {fmtDate(line.date)} · <bdi className="font-mono break-all">{line.ref}</bdi>
                        </p>
                      </div>
                      <div className="text-end shrink-0">
                        {line.debit ? (
                          <p className="tabular-nums text-ink" dir="ltr">
                            +{formatCurrency(line.debit)}
                          </p>
                        ) : null}
                        {line.credit ? (
                          <p className="tabular-nums text-success-ink" dir="ltr">
                            −{formatCurrency(line.credit)}
                          </p>
                        ) : null}
                        <p className="text-xs font-bold text-ink-muted">
                          الرصيد <span className="tabular-nums">{formatCurrency(line.balance)}</span>
                        </p>
                      </div>
                    </div>
                  </li>
                ))}
                {statement.lines.length === 0 && (
                  <li className="py-8 text-center text-ink-muted">لا توجد حركات في هذه الفترة.</li>
                )}
              </ul>

              <div className="hidden md:block relative overflow-x-auto border border-border-subtle rounded-control">
                <table className="w-full text-start text-sm min-w-[40rem]">
                  <thead className="bg-surface-muted text-ink-muted text-xs border-b border-border-subtle">
                    <tr>
                      <th className="p-2.5 text-center w-28">التاريخ</th>
                      <th className="p-2.5 w-48 text-start">المرجع</th>
                      <th className="p-2.5 text-start">البيان</th>
                      <th className="p-2.5 text-center w-28">مدين</th>
                      <th className="p-2.5 text-center w-28">دائن</th>
                      <th className="p-2.5 text-center w-32">الرصيد</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border-subtle">
                    <tr className="bg-surface-muted/60">
                      <td className="p-2.5 text-center text-ink-muted">{fmtDate(statement.from)}</td>
                      <td className="p-2.5">—</td>
                      <td className="p-2.5 font-bold text-ink-muted">رصيد مرحّل</td>
                      <td className="p-2.5" />
                      <td className="p-2.5" />
                      <td className="p-2.5 text-center font-bold tabular-nums">
                        {formatCurrency(statement.broughtForward)}
                      </td>
                    </tr>
                    {statement.lines.map((line, i) => (
                      <tr key={`${line.ref}-${i}`} className="hover:bg-surface-muted/50">
                        <td className="p-2.5 text-center text-ink-muted whitespace-nowrap">{fmtDate(line.date)}</td>
                        <td className="p-2.5 font-mono text-xs break-all">
                          <bdi>{line.ref}</bdi>
                        </td>
                        <td className="p-2.5 text-ink">{line.description}</td>
                        <td className="p-2.5 text-center tabular-nums text-ink">
                          {line.debit ? formatCurrency(line.debit) : ''}
                        </td>
                        <td className="p-2.5 text-center tabular-nums text-success-ink">
                          {line.credit ? formatCurrency(line.credit) : ''}
                        </td>
                        <td className="p-2.5 text-center font-bold tabular-nums">{formatCurrency(line.balance)}</td>
                      </tr>
                    ))}
                    {statement.lines.length === 0 && (
                      <tr>
                        <td colSpan={6} className="p-8 text-center text-ink-muted">
                          لا توجد حركات في هذه الفترة.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </>
          ) : null}
        </div>
      </Modal>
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
    </>
  );
};
