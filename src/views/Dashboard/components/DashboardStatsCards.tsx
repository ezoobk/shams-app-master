import React from 'react';
import { CheckCircle2, Factory, FileText, Users } from 'lucide-react';
import { StatCard } from '../../../components/ui/Card';

export interface DashboardStatsCardsProps {
  activeWorkOrdersCount: number;
  readyWorkOrdersCount: number;
  invoicesCount: number;
  customersCount: number;
  onGoToWorkOrders?: () => void;
  onGoToInvoices?: () => void;
  onGoToCustomers?: () => void;
}

const Unit: React.FC<{ children: React.ReactNode }> = ({ children }) => (
  <span className="text-sm font-medium text-ink-muted ms-1">{children}</span>
);

export const DashboardStatsCards: React.FC<DashboardStatsCardsProps> = ({
  activeWorkOrdersCount,
  readyWorkOrdersCount,
  invoicesCount,
  customersCount,
  onGoToWorkOrders,
  onGoToInvoices,
  onGoToCustomers,
}) => {
  return (
    <div data-guide="dash-stats" className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
      <StatCard
        label="قيد التصنيع"
        icon={Factory}
        value={
          <>
            {activeWorkOrdersCount}
            <Unit>منتج</Unit>
          </>
        }
        onClick={onGoToWorkOrders}
      />
      <StatCard
        label="جاهز للبيع"
        icon={CheckCircle2}
        value={
          <>
            {readyWorkOrdersCount}
            <Unit>منتج</Unit>
          </>
        }
        note={readyWorkOrdersCount > 0 ? 'بانتظار التسليم أو الفوترة' : undefined}
        noteTone="success"
        onClick={onGoToWorkOrders}
      />
      <StatCard label="إجمالي الفواتير" icon={FileText} value={invoicesCount} onClick={onGoToInvoices} />
      <StatCard label="إجمالي العملاء" icon={Users} value={customersCount} onClick={onGoToCustomers} />
    </div>
  );
};
