import React, { useMemo, useState } from 'react';
import { Undo2 } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { formatCurrency } from '../../utils/formatters';
import { useCustomers } from '../../context/CustomersContext';
import { useToast } from '../../context/ToastContext';
import { logAudit } from '../../context/AuditLogContext';
import { returnInvoice } from '../../api/salesReturnApi';
import {
  returnModesFor,
  returnedProducts,
  returnSummary,
  type ReturnMode,
  type ReturnResult,
  type ReturnableInvoice,
} from '../../config/salesReturn';

const REFRESHED = ['invoices', 'deleted_invoices', 'work_orders'];

/**
 * Confirms a sales return (استرجاع) and says exactly what it undoes: the invoice leaves the register for
 * the archive, its products go back to their work orders, and a paid amount is either kept as the
 * customer's credit or paid back from the till.
 */
export const ReturnInvoiceDialog: React.FC<{
  invoice: ReturnableInvoice;
  onClose: () => void;
  onReturned?: (result: ReturnResult) => void;
}> = ({ invoice: given, onClose, onReturned }) => {
  const toast = useToast();
  const { customers } = useCustomers();
  const cashId = customers.find((c) => c.isCash)?.id;
  // An invoice on the cash customer's own record is a walk-in's too: its money is only paid back.
  const invoice = useMemo(
    () => (cashId && given.customerId === cashId ? { ...given, customerId: undefined } : given),
    [given, cashId],
  );
  const modes = useMemo(() => returnModesFor(invoice), [invoice]);
  const products = useMemo(() => returnedProducts(invoice), [invoice]);
  const [mode, setMode] = useState<ReturnMode | null>(modes[0] ?? null);
  const [busy, setBusy] = useState(false);
  const paid = invoice.paidAmount ?? 0;
  const isCash = !invoice.customerId;

  const submit = async () => {
    if (busy) return;
    setBusy(true);
    const res = await returnInvoice(invoice.id, modes.length > 0 ? mode : null);
    setBusy(false);
    if (!res.success || !res.data) {
      toast.error(res.error || 'تعذّر استرجاع الفاتورة.');
      return;
    }
    const r = res.data;
    // No targetCollection: a return is undone by a new sale, not by reverting this log entry.
    logAudit({
      actionType: 'delete',
      entityType: 'فواتير المبيعات',
      entityId: r.invoiceId,
      title: `استرجاع الفاتورة ${r.invoiceId}`,
      details: `العميل: ${r.customerName} | الصافي: ${formatCurrency(r.netTotal)} د.ل | المدفوع: ${formatCurrency(r.paid)} د.ل${
        r.mode === 'refund' ? ` (رُدّ بـ ${r.refunds.map((x) => x.id).join('، ')})` : r.mode === 'credit' ? ' (رصيد للعميل)' : ''
      } | منتجات عادت: ${r.restoredSerials.length}`,
    });
    for (const detail of REFRESHED) window.dispatchEvent(new CustomEvent('shams-db-change', { detail }));
    toast.success(returnSummary(r, (n) => `${formatCurrency(n)} د.ل`), 7000);
    onReturned?.(r);
    onClose();
  };

  const option = (value: ReturnMode, title: string, body: string) => (
    <label
      key={value}
      className={`flex gap-3 items-start rounded-control border p-3 cursor-pointer ${
        mode === value ? 'border-brand-primary bg-brand-soft' : 'border-border-subtle'
      }`}
    >
      <input
        type="radio"
        name="return-mode"
        className="mt-1"
        checked={mode === value}
        onChange={() => setMode(value)}
      />
      <span>
        <b className="block text-ink">{title}</b>
        <span className="text-ink-muted">{body}</span>
      </span>
    </label>
  );

  return (
    <Modal
      isOpen
      onClose={() => !busy && onClose()}
      role="alertdialog"
      size="md"
      closeOnBackdrop={false}
      title={
        <span className="flex items-center gap-2 min-w-0">
          <Undo2 className="w-5 h-5 text-warning-ink shrink-0" aria-hidden="true" />
          <span className="truncate">
            استرجاع الفاتورة <bdi>{invoice.id}</bdi>
          </span>
        </span>
      }
      footer={
        <>
          <Button variant="secondary" disabled={busy} onClick={onClose} data-autofocus>
            إلغاء
          </Button>
          <Button variant="danger" icon={Undo2} loading={busy} onClick={() => void submit()}>
            {mode === 'refund' && paid > 0 ? `استرجاع وردّ ${formatCurrency(paid)}` : 'استرجاع الفاتورة'}
          </Button>
        </>
      }
    >
      <div className="space-y-4 text-sm leading-relaxed">
        <p>
          فاتورة <b>{invoice.customerName}</b> بقيمة{' '}
          <b className="tabular-nums whitespace-nowrap">{formatCurrency(invoice.netTotal)} د.ل</b>. عند الاسترجاع:
        </p>
        <ul className="list-disc ps-5 space-y-1">
          <li>تخرج الفاتورة من سجل الصادر والحسابات والتقارير، وتُحفظ في «المحذوفات» معلَّمة «مسترجعة».</li>
          {products.length > 0 ? (
            <li>
              تعود {products.length === 1 ? 'هذه المنتجات' : `هذه المنتجات (${products.length})`} إلى أوامر التصنيع
              وتصبح متاحة للبيع:
              <ul className="mt-1 space-y-0.5">
                {products.slice(0, 8).map((p) => (
                  <li key={p.serialNumber}>
                    {p.desc} — <bdi className="tabular-nums">{p.serialNumber}</bdi>
                  </li>
                ))}
                {products.length > 8 && <li>و{products.length - 8} منتجات أخرى</li>}
              </ul>
            </li>
          ) : (
            <li>لا منتجات بأرقام تسلسلية في الفاتورة، فلا يتغير شيء في أوامر التصنيع.</li>
          )}
          {modes.length === 0 && <li>لم يُدفع شيء على هذه الفاتورة، فلا حركة على الخزينة أو الحساب.</li>}
        </ul>

        {modes.length > 0 && (
          <fieldset className="space-y-2">
            <legend className="font-bold text-ink mb-1">
              دُفع على الفاتورة <span className="tabular-nums">{formatCurrency(paid)} د.ل</span>. ماذا يُفعل به؟
            </legend>
            {modes.includes('credit') &&
              option(
                'credit',
                'إبقاؤه رصيداً للعميل',
                'يُسدَّد به ما على العميل من فواتير مفتوحة، الأقدم أولاً، والباقي يبقى رصيداً له. لا حركة على الخزينة.',
              )}
            {option(
              'refund',
              'ردّه نقداً',
              `يُصدر سند صرف بـ ${formatCurrency(paid)} د.ل باسم ${invoice.customerName} بنفس طريقة الدفع (النقد نقداً، والبطاقة إلى البطاقة)، ينقص من الخزينة ويظهر في كشف حسابه.`,
            )}
            {isCash && (
              <p className="text-ink-muted">الزبون النقدي ليس له حساب، فيُردّ إليه المبلغ نقداً فقط.</p>
            )}
          </fieldset>
        )}
      </div>
    </Modal>
  );
};
