import React from 'react';
import { Wrench, FileCheck2, Truck } from 'lucide-react';
import { CustomerSelect } from '../../../components/ui/CustomerSelect';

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
    <div className="fixed bottom-0 left-0 right-0 md:right-64 bg-white border-t border-slate-300 shadow-[0_-10px_30px_rgba(0,0,0,0.1)] p-4 z-40">
      <div className="w-full 2xl:max-w-[1800px] mx-auto flex flex-col md:flex-row justify-between items-center gap-4">
        <div className="font-bold text-indigo-900 flex items-center gap-2">
          <span className="bg-indigo-100 text-indigo-800 px-3 py-1 rounded-full text-sm">
            {selectedCount}
          </span>{' '}
          منتجات محددة للفوترة أو النقل
        </div>

        <div className="flex flex-col md:flex-row gap-2 w-full md:w-auto items-center flex-wrap justify-end">
          {mixedSaleStatus && (
            <div className="text-amber-800 text-xs font-bold px-3 py-1.5 bg-amber-50 border border-amber-200 rounded-lg">
              المنتجات المختارة خليط (متاح لإصدار فاتورة إنتاجية فنيين)
            </div>
          )}

          {hasInvoicesCreatePermission && (
            <>
              <button
                onClick={onOpenTechnicianInvoiceModal}
                className="bg-amber-600 hover:bg-amber-700 text-white px-6 py-2.5 rounded-lg font-bold shadow-md flex items-center justify-center gap-2 transition-colors shrink-0 cursor-pointer"
                title="إصدار فاتورة إنتاجية لفنيي الكهرباء، السباكة، وغيرها بأرقام تصنيع المنتجات"
              >
                <Wrench className="w-5 h-5" />
                <span>إصدار فاتورة إنتاجية ({selectedCount})</span>
              </button>

              {allUnsold && (
                <>
                  <CustomerSelect
                    value={finalCustomer}
                    onChange={onFinalCustomerChange}
                    direction="up"
                  />
                  <button
                    onClick={onCreateFinalInvoice}
                    className="bg-indigo-600 text-white px-8 py-2.5 rounded-lg font-bold hover:bg-indigo-700 shadow-md flex items-center justify-center gap-2 shrink-0 cursor-pointer"
                  >
                    <FileCheck2 className="w-5 h-5" /> إصدار فاتورة نهائية
                  </button>
                </>
              )}

              {allSold && (
                <button
                  onClick={onPrepareShippingModal}
                  className="bg-emerald-600 text-white px-8 py-2.5 rounded-lg font-bold hover:bg-emerald-700 shadow-md flex items-center justify-center gap-2 shrink-0 cursor-pointer"
                >
                  <Truck className="w-5 h-5" /> إنشاء أمر نقل
                </button>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
};
