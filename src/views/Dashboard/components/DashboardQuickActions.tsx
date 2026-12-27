import React from 'react';
import { Factory, FileCheck2, FileText, Mail, Truck } from 'lucide-react';
import { Button } from '../../../components/ui/Button';

export interface DashboardQuickActionsProps {
  canQaEstimates: boolean;
  canQaFinalInvoices: boolean;
  canQaWorkOrders: boolean;
  canQaShipping: boolean;
  canQaLetters: boolean;
  onCreateInvoice: (type: 'مبدئية' | 'نهائية') => void;
  onGoToEstimates: () => void;
  onGoToShippingQueue: () => void;
  onGoToCreateLetter: () => void;
}

/** Create-actions row shown in the dashboard header; the final invoice is the primary action. */
export const DashboardQuickActions: React.FC<DashboardQuickActionsProps> = ({
  canQaEstimates,
  canQaFinalInvoices,
  canQaWorkOrders,
  canQaShipping,
  canQaLetters,
  onCreateInvoice,
  onGoToEstimates,
  onGoToShippingQueue,
  onGoToCreateLetter,
}) => {
  return (
    <div data-guide="dash-quick" className="flex flex-wrap items-center gap-2">
      {canQaLetters && (
        <Button variant="secondary" icon={Mail} onClick={onGoToCreateLetter}>
          مراسلة
        </Button>
      )}
      {canQaShipping && (
        <Button variant="secondary" icon={Truck} onClick={onGoToShippingQueue}>
          أمر نقل
        </Button>
      )}
      {canQaWorkOrders && (
        <Button variant="secondary" icon={Factory} onClick={onGoToEstimates}>
          أمر تصنيع
        </Button>
      )}
      {canQaEstimates && (
        <Button variant="secondary" icon={FileText} onClick={() => onCreateInvoice('مبدئية')}>
          فاتورة مبدئية
        </Button>
      )}
      {canQaFinalInvoices && (
        <Button icon={FileCheck2} onClick={() => onCreateInvoice('نهائية')}>
          فاتورة نهائية
        </Button>
      )}
    </div>
  );
};
