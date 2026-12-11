import React from 'react';
import { Lock } from 'lucide-react';
import { Badge } from '../../../../components/ui/Badge';

/** Payroll status of a transaction: closed (approved month) or still a draft. */
export const TransactionLockBadge: React.FC<{ locked: boolean }> = ({ locked }) =>
  locked ? (
    <Badge tone="neutral">
      <Lock className="h-3 w-3" aria-hidden />
      معتمد ومغلق
    </Badge>
  ) : (
    <Badge tone="warning">قيد الاستحقاق (مسودة)</Badge>
  );

