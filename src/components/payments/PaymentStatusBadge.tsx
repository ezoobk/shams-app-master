import React from 'react';
import { PAYMENT_STATUS_LABELS_AR, paymentStatusOf, type PaymentStatus } from '../../config/payments';

const STATUS_CLASSES: Record<PaymentStatus, string> = {
  paid: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  partial: 'bg-amber-50 text-amber-800 border-amber-200',
  unpaid: 'bg-red-50 text-red-700 border-red-200',
};

export const PaymentStatusBadge: React.FC<{ netTotal?: number; paidAmount?: number; className?: string }> = ({
  netTotal,
  paidAmount,
  className = '',
}) => {
  const status = paymentStatusOf(netTotal, paidAmount);
  return (
    <span className={`inline-block px-2 py-0.5 rounded-full text-[11px] font-bold border whitespace-nowrap ${STATUS_CLASSES[status]} ${className}`}>
      {PAYMENT_STATUS_LABELS_AR[status]}
    </span>
  );
};
