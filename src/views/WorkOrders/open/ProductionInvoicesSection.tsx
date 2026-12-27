import React, { useMemo, useState } from 'react';
import { Link2, Link2Off, Plus, Printer } from 'lucide-react';
import { bulkUpsert } from '../../../api/client';
import { Button, IconButton } from '../../../components/ui/Button';
import type { OpenOrderLine } from '../../../config/openWorkOrder';
import { round3 } from '../../../config/openWorkOrder';
import { linkableProductionInvoices, productionInvoicesTotal } from '../../../config/productionInvoice';
import { useAuth } from '../../../context/AuthContext';
import { useConfirm } from '../../../context/ConfirmContext';
import { useInvoices } from '../../../context/InvoicesContext';
import { usePrint } from '../../../context/PrintContext';
import { useToast } from '../../../context/ToastContext';
import type { Invoice } from '../../../types';
import { formatCurrency } from '../../../utils/formatters';
import { LinkProductionInvoiceModal } from './LinkProductionInvoiceModal';
import { ProductionInvoiceModal } from './ProductionInvoiceModal';

export interface ProductionInvoicesSectionProps {
  order: { id: string; title: string };
  lines: OpenOrderLine[];
  /** Labour lines of the order at cost, to compare with what the technicians are owed. */
  labour: number;
  invoices: Invoice[];
  /** Asked before the print preview, which replaces the page. False keeps the user here. */
  beforePrint: () => Promise<boolean>;
}

/** Technicians' production invoices made for an open order, outside its lines, percentage and customer invoice. */
export const ProductionInvoicesSection: React.FC<ProductionInvoicesSectionProps> = ({ order, lines, labour, invoices, beforePrint }) => {
  const { hasPermission } = useAuth();
  const { invoices: allInvoices, setInvoices } = useInvoices();
  const { setPrintData } = usePrint();
  const confirm = useConfirm();
  const toast = useToast();
  const [adding, setAdding] = useState(false);
  const [linking, setLinking] = useState(false);
  const linkable = useMemo(() => linkableProductionInvoices(allInvoices), [allInvoices]);
  const total = productionInvoicesTotal(invoices);
  const difference = round3(labour - total);

  /** Null takes the invoice off the order. Returns the server's reason when it could not be saved. */
  const setLink = async (invoice: Invoice, openWorkOrderId: string | null): Promise<string | null> => {
    const next: Invoice = { ...invoice, openWorkOrderId };
    const res = await bulkUpsert('invoices', [next]);
    if (!res.success) return res.error || 'تعذر حفظ الفاتورة.';
    setInvoices((prev) => prev.map((i) => (i.id === next.id ? next : i)));
    return null;
  };

  const unlink = async (invoice: Invoice) => {
    const ok = await confirm({
      title: 'فك ربط فاتورة الإنتاجية',
      message: `تبقى الفاتورة ${invoice.id} في سجل الصادر، ولا تُحسب ضمن هذا الأمر. يمكنك إعادتها من «ربط فاتورة موجودة».`,
      confirmLabel: 'فك الربط',
      variant: 'primary',
    });
    if (!ok) return;
    const problem = await setLink(invoice, null);
    if (problem) toast.error(problem);
  };

  const link = async (invoice: Invoice): Promise<string | null> => {
    const problem = await setLink(invoice, order.id);
    if (!problem) {
      setLinking(false);
      toast.success(`رُبطت الفاتورة ${invoice.id} بالأمر`);
    }
    return problem;
  };

  return (
    <section aria-labelledby="owo-production-title" className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 id="owo-production-title" className="font-bold text-ink">
            إنتاجية الفنيين
          </h3>
          <p className="text-xs text-ink-muted">لا تدخل في بنود الأمر، ولا تظهر في طباعته أو في فاتورة العميل.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {hasPermission('invoices', 'edit') && linkable.length > 0 && (
            <Button size="sm" variant="ghost" icon={Link2} onClick={() => setLinking(true)}>
              ربط فاتورة موجودة
            </Button>
          )}
          {hasPermission('invoices', 'create') && (
            <Button size="sm" variant="soft" icon={Plus} onClick={() => setAdding(true)}>
              فاتورة إنتاجية
            </Button>
          )}
        </div>
      </div>

      {invoices.length > 0 && (
        <>
          <ul className="divide-y divide-border-subtle rounded-card border border-border-subtle">
            {invoices.map((inv) => {
              const specialty = inv.items.find((i) => i.specialty)?.specialty;
              return (
                <li key={inv.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2 text-sm">
                  <span className="font-semibold text-ink">{inv.customerName}</span>
                  {specialty && <span className="text-ink-muted">{specialty}</span>}
                  <bdi className="font-mono text-xs text-ink-muted">{inv.id}</bdi>
                  <span className="text-ink-muted">{String(inv.date).slice(0, 10)}</span>
                  <bdi className="font-mono font-bold ms-auto">{formatCurrency(inv.netTotal)}</bdi>
                  <span className="flex items-center">
                    {hasPermission('invoices', 'print') && (
                      <IconButton
                        icon={Printer}
                        size="sm"
                        variant="ghost"
                        label={`طباعة ${inv.id}`}
                        onClick={async () => {
                          if (await beforePrint()) setPrintData({ type: 'INVOICE', data: inv, printMode: 'a4' });
                        }}
                      />
                    )}
                    {hasPermission('invoices', 'edit') && (
                      <IconButton icon={Link2Off} size="sm" variant="ghost" label={`فك ربط ${inv.id}`} onClick={() => void unlink(inv)} />
                    )}
                  </span>
                </li>
              );
            })}
          </ul>
          <dl className="flex flex-wrap gap-x-8 gap-y-2 text-sm">
            <div>
              <dt className="text-ink-muted">العمالة المحسوبة على العميل (قبل النسبة)</dt>
              <dd className="font-mono font-bold text-ink">
                <bdi>{formatCurrency(labour)}</bdi>
              </dd>
            </div>
            <div>
              <dt className="text-ink-muted">إنتاجية الفنيين</dt>
              <dd className="font-mono font-bold text-ink">
                <bdi>{formatCurrency(total)}</bdi>
              </dd>
            </div>
            <div>
              <dt className="text-ink-muted">الفرق</dt>
              <dd className={`font-mono font-bold ${difference < 0 ? 'text-danger-ink' : 'text-ink'}`}>
                <bdi dir="ltr">{formatCurrency(difference)}</bdi>
              </dd>
            </div>
          </dl>
        </>
      )}

      {adding && <ProductionInvoiceModal order={order} lines={lines} onClose={() => setAdding(false)} />}
      {linking && <LinkProductionInvoiceModal invoices={linkable} onLink={link} onClose={() => setLinking(false)} />}
    </section>
  );
};
