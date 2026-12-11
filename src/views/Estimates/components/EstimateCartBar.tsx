import React from 'react';
import { Factory, FileText, X } from 'lucide-react';
import { CustomerSelect } from '../../../components/ui/CustomerSelect';
import type { EstimateCartItem } from '../../../types';
import { ProductSpecsInline } from '../../../components/ui/ProductSpecsInline';
import { Button, IconButton } from '../../../components/ui/Button';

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
    <div
      role="region"
      aria-label="سلة التقديرات"
      className="fixed bottom-0 start-0 end-0 md:start-64 bg-surface-card border-t border-border-subtle shadow-overlay p-3 sm:p-4 max-h-[75dvh] overflow-y-auto z-40"
    >
      <div className="max-w-6xl mx-auto flex flex-col lg:flex-row items-center gap-4 lg:gap-6">
        <div className="flex-1 flex gap-3 overflow-x-auto pb-2 scrollbar-hide w-full px-1">
          {cart.map((item) => (
            <div
              key={item.id}
              className="bg-brand-soft/60 border border-brand-soft-strong rounded-control p-3 min-w-[200px] sm:min-w-[220px] flex-shrink-0 relative"
            >
              <IconButton
                icon={X}
                label={`إزالة ${item.desc} من السلة`}
                size="sm"
                className="absolute top-1 end-1 !h-7 !w-7 hover:text-danger-ink"
                onClick={() => setCart(cart.filter((c) => c.id !== item.id))}
              />
              <div className="font-semibold text-sm text-ink truncate pe-7 mb-1">{item.desc}</div>
              <div className="text-xs text-ink-muted mb-2 truncate">
                <ProductSpecsInline item={item} valueClassName="" />
              </div>
              <label className="flex items-center gap-2 mt-2 bg-surface-card px-2 h-9 rounded-control border border-border-subtle focus-within:border-brand-primary">
                <span className="text-xs text-ink-muted">الكمية:</span>
                <input
                  type="number"
                  min="1"
                  value={item.requestedQty}
                  onChange={(e) =>
                    setCart(cart.map((c) => (c.id === item.id ? { ...c, requestedQty: Number(e.target.value) } : c)))
                  }
                  className="w-full text-sm font-semibold text-center outline-none bg-transparent tabular-nums"
                />
              </label>
            </div>
          ))}
        </div>
        <div className="flex flex-col sm:flex-row gap-3 w-full lg:w-auto items-stretch sm:items-center shrink-0 border-t lg:border-t-0 lg:border-s border-border-subtle pt-3 lg:pt-0 lg:ps-6">
          {canCreateWorkOrder && (
            <Button variant="secondary" icon={Factory} onClick={onCreateWorkOrder} className="w-full sm:w-auto">
              أوامر عمل للمصنع
            </Button>
          )}
          {canCreateWorkOrder && canCreateInvoice && <div className="hidden sm:block w-px h-10 bg-border-subtle" />}
          {canCreateInvoice && (
            <div className="flex flex-col gap-2 w-full sm:w-auto">
              <CustomerSelect value={proformaCustomer} onChange={setProformaCustomer} direction="up" />
              <Button icon={FileText} onClick={onCreateProforma} fullWidth>
                إصدار فاتورة مبدئية
              </Button>
            </div>
          )}
          {!canCreateWorkOrder && !canCreateInvoice && (
            <div className="text-xs text-ink-muted p-2 bg-surface-muted rounded-control">
              صلاحياتك الحالية للعرض فقط ولا تتيح إصدار فواتير أو أوامر عمل.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
