import React from 'react';
import { Wrench, FileCheck2, Truck } from 'lucide-react';
import { CustomerSelect } from '../../../components/ui/CustomerSelect';
import { Button } from '../../../components/ui/Button';
import { Badge } from '../../../components/ui/Badge';

export interface WorkOrdersSelectionBarProps {
  selectedCount: number;
  mixedSaleStatus: boolean;
  allUnsold: boolean;
  allSold: boolean;
  finalCustomer: string;
  hasInvoicesCreatePermission: boolean;
  onFinalCustomerChange: (id: string) => void;
  onOpenTechnicianInvoiceModal: () => void;
  onCreateFinalInvoice: () => void;
  onPrepareShippingModal: () => void;
}

export const WorkOrdersSelectionBar: React.FC<WorkOrdersSelectionBarProps> = ({
  selectedCount,
  mixedSaleStatus,
  allUnsold,
  allSold,
  finalCustomer,
  hasInvoicesCreatePermission,
  onFinalCustomerChange,
  onOpenTechnicianInvoiceModal,
  onCreateFinalInvoice,
  onPrepareShippingModal,
}) => {
  if (selectedCount === 0) return null;

  return (
    <div
      role="region"
      aria-label="المنتجات المحددة"
      className="fixed bottom-0 left-0 right-0 md:right-64 bg-surface-card border-t border-border-subtle shadow-overlay p-3 sm:p-4 z-40"
    >
      <div className="w-full 2xl:max-w-[1800px] mx-auto flex flex-col md:flex-row justify-between items-center gap-3">
        <div className="font-semibold text-ink flex items-center gap-2">
          <span className="bg-brand-soft text-brand-ink px-2.5 py-0.5 rounded-full text-sm tabular-nums">{selectedCount}</span>
          منتجات محددة للفوترة أو النقل
        </div>

        <div className="flex flex-col md:flex-row gap-2 w-full md:w-auto items-stretch md:items-center flex-wrap justify-end">
          {mixedSaleStatus && <Badge tone="warning">المنتجات المختارة خليط (متاح لإصدار فاتورة إنتاجية فنيين)</Badge>}

          {hasInvoicesCreatePermission && (
            <>
              <Button
                variant="secondary"
                icon={Wrench}
                onClick={onOpenTechnicianInvoiceModal}
                title="إصدار فاتورة إنتاجية لفنيي الكهرباء، السباكة، وغيرها بأرقام تصنيع المنتجات"
              >
                فاتورة إنتاجية ({selectedCount})
              </Button>

              {allUnsold && (
                <>
                  <CustomerSelect value={finalCustomer} onChange={onFinalCustomerChange} direction="up" />
                  <Button icon={FileCheck2} onClick={onCreateFinalInvoice}>
                    إصدار فاتورة نهائية
                  </Button>
                </>
              )}

              {allSold && (
                <Button icon={Truck} onClick={onPrepareShippingModal}>
                  إنشاء أمر نقل
                </Button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
