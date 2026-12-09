import React, { useState } from 'react';
import { FileCheck2, Printer } from 'lucide-react';
import type { SubscriptionInvoiceView } from '../../api/subscriptionApi';
import type { ResponsiveViewMode } from '../../hooks/useResponsiveViewMode';
import { Badge } from '../../components/ui/Badge';
import { IconButton } from '../../components/ui/Button';
import { Card, CardHeader } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { BillingViewModeToggle } from './BillingViewModeToggle';
import { SubscriptionInvoicesCardsGrid } from './SubscriptionInvoicesCardsGrid';
import { SubscriptionInvoicePrintModal } from './SubscriptionInvoicePrintModal';
import { BillingLoading, InvoicePaidBadge } from './BillingParts';
import { cycleLabel, formatDateAr, methodLabel } from './billingLabels';

interface SubscriptionInvoicesCardProps {
  invoices: SubscriptionInvoiceView[];
  loading: boolean;
  viewMode: ResponsiveViewMode;
  onViewModeChange: (mode: ResponsiveViewMode) => void;
}

const TH = 'py-2.5 px-3 text-start text-xs font-semibold text-ink-muted whitespace-nowrap';

export const SubscriptionInvoicesCard: React.FC<SubscriptionInvoicesCardProps> = ({
  invoices,
  loading,
  viewMode,
  onViewModeChange,
}) => {
  const [selectedInvoice, setSelectedInvoice] = useState<SubscriptionInvoiceView | null>(null);

  return (
    <Card flush>
      <CardHeader
        divided
        title="فواتير الاشتراك الرسمية"
        description="سجل الفواتير الصادرة تلقائياً بالدينار الليبي عند كل تفعيل أو تجديد"
        icon={FileCheck2}
        actions={
          <>
            <Badge tone="brand">
              <span className="tabular-nums">{invoices.length}</span> فواتير
            </Badge>
            <BillingViewModeToggle viewMode={viewMode} onChange={onViewModeChange} />
          </>
        }
      />

      {loading ? (
        <BillingLoading label="جارٍ تحميل الفواتير..." />
      ) : invoices.length === 0 ? (
        <div className="p-4 sm:p-5">
          <EmptyState
            icon={FileCheck2}
            title="لا توجد فواتير اشتراك مصدرة حتى الآن"
            description="تصدر الفاتورة الرسمية تلقائياً فور اعتماد الإيصال أو تفعيل القسيمة."
          />
        </div>
      ) : viewMode === 'table' ? (
        <div className="relative overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-surface-muted">
              <tr>
                <th className={TH}>رقم الفاتورة</th>
                <th className={TH}>تاريخ الإصدار</th>
                <th className={TH}>الباقة / الدورة</th>
                <th className={TH}>الفترة المغطاة</th>
                <th className={TH}>طريقة السداد</th>
                <th className={TH}>الإجمالي</th>
                <th className={TH}>الحالة</th>
                <th className={TH}>
                  <span className="sr-only">إجراءات</span>
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {invoices.map((inv) => (
                <tr key={inv.id} className="hover:bg-surface-muted/60">
                  <td className="py-3 px-3 font-mono font-semibold text-brand-ink whitespace-nowrap">
                    <span dir="ltr">{inv.invoiceNumber}</span>
                  </td>
                  <td className="py-3 px-3 text-xs text-ink-muted whitespace-nowrap">
                    <span className="whitespace-nowrap">{formatDateAr(inv.issuedAt)}</span>
                  </td>
                  <td className="py-3 px-3 text-ink min-w-[160px]">
                    <div className="font-semibold">{inv.planNameArSnapshot}</div>
                    <div className="text-xs text-ink-muted">{cycleLabel(inv.billingCycle)}</div>
                  </td>
                  <td className="py-3 px-3 text-xs text-ink-muted whitespace-nowrap">
                    <div>من {formatDateAr(inv.periodStart)}</div>
                    <div>إلى {formatDateAr(inv.periodEnd)}</div>
                  </td>
                  <td className="py-3 px-3 text-xs text-ink min-w-[120px] max-w-[180px]">
                    <div className="font-semibold whitespace-nowrap">{methodLabel(inv.paymentMethod)}</div>
                    {inv.paymentReferenceSnapshot && (
                      <div className="text-[11px] text-ink-muted break-words">
                        {inv.paymentReferenceSnapshot}
                      </div>
                    )}
                  </td>
                  <td className="py-3 px-3 font-semibold font-mono tabular-nums text-ink whitespace-nowrap">
                    {inv.totalAmount.toFixed(3)} {inv.currency}
                  </td>
                  <td className="py-3 px-3">
                    <InvoicePaidBadge />
                  </td>
                  <td className="py-3 px-3 text-end">
                    <IconButton
                      icon={Printer}
                      label={`عرض / طباعة الفاتورة ${inv.invoiceNumber}`}
                      size="sm"
                      onClick={() => setSelectedInvoice(inv)}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="p-4 sm:p-5">
          <SubscriptionInvoicesCardsGrid invoices={invoices} onSelectInvoice={setSelectedInvoice} />
        </div>
      )}

      <SubscriptionInvoicePrintModal invoice={selectedInvoice} onClose={() => setSelectedInvoice(null)} />
    </Card>
  );
};
