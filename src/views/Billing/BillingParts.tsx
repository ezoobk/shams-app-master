import React from 'react';
import { CheckCircle2, Clock, Loader2, XCircle } from 'lucide-react';
import type { PaymentReceiptView } from '../../api/subscriptionApi';
import { Badge } from '../../components/ui/Badge';

export const InvoicePaidBadge: React.FC = () => (
  <Badge tone="success" className="shrink-0">
    <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
    مدفوعة
  </Badge>
);

export const ReceiptStatusBadge: React.FC<{ status: PaymentReceiptView['status'] }> = ({ status }) => {
  if (status === 'approved') {
    return (
      <Badge tone="success" className="shrink-0">
        <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
        معتمد
      </Badge>
    );
  }
  if (status === 'pending_review') {
    return (
      <Badge tone="warning" className="shrink-0">
        <Clock className="w-3.5 h-3.5" aria-hidden="true" />
        بانتظار المراجعة
      </Badge>
    );
  }
  if (status === 'rejected') {
    return (
      <Badge tone="danger" className="shrink-0">
        <XCircle className="w-3.5 h-3.5" aria-hidden="true" />
        مرفوض
      </Badge>
    );
  }
  return null;
};

export const BillingLoading: React.FC<{ label: string }> = ({ label }) => (
  <div className="flex items-center justify-center gap-2 py-10 text-sm text-ink-muted" role="status">
    <Loader2 className="w-4 h-4 animate-spin" aria-hidden="true" />
    {label}
  </div>
);

/** Small label/value pair used inside the mobile cards. */
export const BillingFact: React.FC<{ label: string; children: React.ReactNode; className?: string }> = ({
  label,
  children,
  className = '',
}) => (
  <div className={`min-w-0 ${className}`}>
    <div className="text-[11px] text-ink-muted">{label}</div>
    <div className="mt-0.5 text-xs font-semibold text-ink">{children}</div>
  </div>
);
