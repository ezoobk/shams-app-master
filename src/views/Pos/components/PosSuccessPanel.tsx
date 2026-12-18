import React from "react";
import { CheckCircle2, Printer, X } from "lucide-react";
import { Button, IconButton } from "../../../components/ui/Button";
import { formatCurrency } from "../../../utils/formatters";
import type { PosSaleState } from "../hooks/usePosSale";

/** The last sale: its number, change to hand back, print the receipt, start a new sale. Never blocks the cashier. */
export const PosSuccessPanel: React.FC<{ pos: PosSaleState }> = ({ pos }) => {
  const sale = pos.lastSale;
  if (!sale) return null;
  return (
    <div
      role="status"
      className="flex flex-wrap items-center gap-3 rounded-card border border-success-ink/30 bg-success-soft px-4 py-3"
    >
      <CheckCircle2
        className="w-6 h-6 text-success-ink shrink-0"
        aria-hidden="true"
      />
      <div className="flex-1 min-w-0 text-sm">
        <p className="font-bold text-ink">
          تم البيع <span className="tabular-nums">{sale.invoice.id}</span>
        </p>
        <p className="text-ink-muted tabular-nums">
          الصافي {formatCurrency(sale.invoice.netTotal)} · المدفوع{" "}
          {formatCurrency(sale.paid)}
          {sale.change > 0 && (
            <>
              {" "}
              ·{" "}
              <span className="font-bold text-success-ink">
                الباقي للزبون {formatCurrency(sale.change)}
              </span>
            </>
          )}
        </p>
      </div>
      {pos.settings.receiptPrint !== "off" && (
        <Button
          size="sm"
          variant="secondary"
          icon={Printer}
          onClick={() => pos.printReceipt(sale.invoice)}
        >
          طباعة الإيصال
        </Button>
      )}
      <IconButton
        icon={X}
        label="إخفاء"
        size="sm"
        onClick={() => pos.setLastSale(null)}
      />
    </div>
  );
};
