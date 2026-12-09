import React from 'react';
import { PAYMENT_STATUS_LABELS_AR, paymentStatusOf, type PaymentStatus } from '../../config/payments';
import { Badge, type BadgeTone } from '../ui/Badge';

const STATUS_TONES: Record<PaymentStatus, BadgeTone> = {
  paid: 'success',
  partial: 'warning',
  unpaid: 'danger',
};

export const PaymentStatusBadge: React.FC<{ netTotal?: number; paidAmount?: number; className?: string }> = ({
  netTotal,
  paidAmount,
  className = '',
}) => {
  const status = paymentStatusOf(netTotal, paidAmount);
  return (
    <Badge tone={STATUS_TONES[status]} className={className}>
      {PAYMENT_STATUS_LABELS_AR[status]}
    </Badge>
  );
};
