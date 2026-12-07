import React from 'react';
import { Factory, X } from 'lucide-react';
import { CustomerSelect } from '../../../components/ui/CustomerSelect';
import type { EstimateCartItem } from '../../../types';
import { ProductSpecsInline } from '../../../components/ui/ProductSpecsInline';

interface EstimateCartBarProps {
  cart: EstimateCartItem[];
  setCart: (cart: EstimateCartItem[]) => void;
  proformaCustomer: string;
  setProformaCustomer: (customerId: string) => void;
  canCreateWorkOrder: boolean;
  canCreateInvoice: boolean;
  onCreateWorkOrder: () => void;
  onCreateProforma: () => void;
}

/** Sticky bottom drawer for converting queued estimates into factory work orders or proforma invoices. */
export const EstimateCartBar: React.FC<EstimateCartBarProps> = ({
  cart,
  setCart,
  proformaCustomer,
  setProformaCustomer,
  canCreateWorkOrder,
  canCreateInvoice,
  onCreateWorkOrder,
  onCreateProforma,
}) => {
  if (cart.length === 0) return null;

  return (
    <div className="fixed bottom-0 start-0 end-0 md:start-64 bg-white border-t border-slate-300 shadow-[0_-10px_30px_rgba(0,0,0,0.1)] p-3 sm:p-4 max-h-[75dvh] overflow-y-auto z-40">
      <div className="max-w-6xl mx-auto flex flex-col lg:flex-row items-center gap-4 lg:gap-6">
        <div className="flex-1 flex gap-3 overflow-x-auto pb-2 scrollbar-hide w-full px-1">
          {cart.map((item) => (
            <div
              key={item.id}
              className="bg-blue-50 border border-blue-200 rounded-lg p-3 min-w-[200px] sm:min-w-[220px] flex-shrink-0 relative shadow-sm"
            >
              <button
                onClick={() => setCart(cart.filter((c) => c.id !== item.id))}
                className="absolute top-2 left-2 text-slate-400 hover:text-red-500"
              >
                <X className="w-4 h-4" />
              </button>
              <div className="font-bold text-sm text-blue-900 truncate pe-6 mb-1">{item.desc}</div>
              <div className="text-xs text-slate-500 mb-2 truncate">
                <ProductSpecsInline item={item} valueClassName="" />
              </div>
              <div className="flex items-center gap-2 mt-2 bg-white p-1 rounded border border-blue-100">
                <span className="text-xs text-slate-500 px-1">الكمية:</span>
                <input
                  type="number"
                  min="1"
                  value={item.requestedQty}
                  onChange={(e) =>
                    setCart(
                      cart.map((c) =>
                        c.id === item.id ? { ...c, requestedQty: Number(e.target.value) } : c,
                      ),
                    )
                  }
                  className="w-full p-1 text-sm font-bold text-center outline-none bg-transparent"
                />
              </div>
            </div>
          ))}
        </div>
        <div className="flex flex-col sm:flex-row gap-3 w-full lg:w-auto items-center shrink-0 border-t lg:border-t-0 lg:border-s border-slate-200 pt-3 lg:pt-0 lg:ps-6">
          {canCreateWorkOrder && (
            <button
              onClick={onCreateWorkOrder}
              className="w-full sm:w-auto min-h-[38px] bg-emerald-600 text-white px-6 py-2.5 rounded-lg font-bold hover:bg-emerald-700 shadow-md flex justify-center items-center gap-2"
            >
              <Factory className="w-5 h-5" /> أوامر عمل للمصنع
            </button>
          )}
          {canCreateWorkOrder && canCreateInvoice && (
            <div className="w-full sm:w-px sm:h-10 bg-slate-200 hidden sm:block" />
          )}
          {canCreateInvoice && (
            <div className="flex flex-col gap-2 w-full sm:w-auto">
              <div className="flex gap-2">
                <CustomerSelect value={proformaCustomer} onChange={setProformaCustomer} direction="up" />
              </div>
              <button
                onClick={onCreateProforma}
                className="min-h-[38px] bg-indigo-600 text-white px-5 py-2.5 rounded-lg text-sm font-bold hover:bg-indigo-700 shadow-md w-full"
              >
                إصدار فاتورة مبدئية
              </button>
            </div>
          )}
          {!canCreateWorkOrder && !canCreateInvoice && (
            <div className="text-xs text-slate-500 font-bold p-2 bg-slate-100 rounded-lg">
              صلاحياتك الحالية للعرض فقط ولا تتيح إصدار فواتير أو أوامر عمل.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
