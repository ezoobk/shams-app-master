import React from 'react';
import { Printer } from 'lucide-react';
import type { SubscriptionInvoiceView } from '../../api/subscriptionApi';
import { Button } from '../../components/ui/Button';
import { BillingFact, InvoicePaidBadge } from './BillingParts';
import { cycleLabel, formatDateAr, methodLabel } from './billingLabels';

interface SubscriptionInvoicesCardsGridProps {
  invoices: SubscriptionInvoiceView[];
  onSelectInvoice: (inv: SubscriptionInvoiceView) => void;
}

/** Mobile-first cards view preserving invoice number, dates, plan, payment method, amount, and print action. */
export const SubscriptionInvoicesCardsGrid: React.FC<SubscriptionInvoicesCardsGridProps> = ({
  invoices,
  onSelectInvoice,
}) => (
  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
    {invoices.map((inv) => (
      <article
        key={inv.id}
        className="rounded-card border border-border-subtle bg-surface-card p-4 flex flex-col justify-between gap-3"
      >
        <div className="space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0">
              <div className="font-mono font-semibold text-brand-ink text-sm break-all">
                <span dir="ltr">{inv.invoiceNumber}</span>
              </div>
              <div className="text-[11px] text-ink-muted mt-0.5">
                الإصدار: <span className="whitespace-nowrap">{formatDateAr(inv.issuedAt)}</span>
              </div>
            </div>
            <InvoicePaidBadge />
          </div>

          <div className="rounded-control bg-surface-muted p-2.5 grid grid-cols-2 gap-x-3 gap-y-2.5">
            <BillingFact label="الباقة / الدورة" className="col-span-2">
              {inv.planNameArSnapshot}{' '}
              <span className="font-normal text-ink-muted">({cycleLabel(inv.billingCycle)})</span>
            </BillingFact>
            <BillingFact label="الفترة" className="col-span-2">
              <span className="whitespace-nowrap">{formatDateAr(inv.periodStart)}</span> —{' '}
              <span className="whitespace-nowrap">{formatDateAr(inv.periodEnd)}</span>
            </BillingFact>
            <BillingFact label="طريقة السداد">
              {methodLabel(inv.paymentMethod)}
              {inv.paymentReferenceSnapshot && (
                <div className="text-[11px] font-normal text-ink-muted break-words">
                  {inv.paymentReferenceSnapshot}
                </div>
              )}
            </BillingFact>
            <BillingFact label="الإجمالي">
              <span className="font-mono tabular-nums whitespace-nowrap">
                {inv.totalAmount.toFixed(3)} {inv.currency}
              </span>
            </BillingFact>
          </div>
        </div>

        <Button variant="secondary" size="sm" icon={Printer} fullWidth onClick={() => onSelectInvoice(inv)}>
          عرض / طباعة
        </Button>
      </article>
    ))}
  </div>
);
