import React from "react";
import { CheckCircle2, Printer, RotateCcw } from "lucide-react";
import { Button } from "../../../components/ui/Button";
import { formatCurrency } from "../../../utils/formatters";
import type { CompletedSale, PosSaleState } from "../hooks/usePosSale";

/** Takes the cart's place after a sale ("stay on the receipt"), until a new sale starts. */
export const PosReceiptPanel: React.FC<{
  pos: PosSaleState;
  sale: CompletedSale;
}> = ({ pos, sale }) => {
  const net = Number(sale.invoice.netTotal) || 0;
  const left = net - sale.paid;
  const rows = [
    { label: "الصافي", value: net, show: true },
    { label: "المدفوع", value: sale.paid, show: true },
    { label: "على الحساب", value: left, show: left > 0.0005 },
    { label: "الباقي للزبون", value: sale.change, show: sale.change > 0 },
  ].filter((r) => r.show);
  return (
    <div role="status" className="space-y-3 text-sm">
      <div className="flex items-center gap-2">
        <CheckCircle2 className="w-6 h-6 text-success-ink" aria-hidden="true" />
        <h2 className="font-bold text-ink">
          تم البيع <span className="tabular-nums">{sale.invoice.id}</span>
        </h2>
      </div>
      <p className="text-ink-muted">{sale.invoice.customerName}</p>
      <ul className="divide-y divide-border-subtle border-y border-border-subtle max-h-[42vh] overflow-y-auto">
        {(sale.invoice.items || []).map((it, i) => (
          <li key={i} className="flex justify-between gap-3 py-1.5">
            <span>
              {it.desc}{" "}
              <span className="text-ink-muted tabular-nums">
                × {Number(it.requestedQty) || 0}
              </span>
            </span>
            <span className="tabular-nums">
              {formatCurrency(
                (Number(it.requestedQty) || 0) * (Number(it.sellPrice) || 0),
              )}
            </span>
          </li>
        ))}
      </ul>
      <dl className="space-y-1">
        {rows.map((r) => (
          <div
            key={r.label}
            className="flex justify-between font-semibold text-ink"
          >
            <dt>{r.label}</dt>
            <dd className="tabular-nums">{formatCurrency(r.value)}</dd>
          </div>
        ))}
      </dl>
      {pos.settings.receiptPrint !== "off" && (
        <Button
          fullWidth
          variant="secondary"
          icon={Printer}
          onClick={() => pos.printReceipt(sale.invoice)}
        >
          طباعة الإيصال
        </Button>
      )}
      <Button
        fullWidth
        size="lg"
        icon={RotateCcw}
        onClick={() => pos.setLastSale(null)}
      >
        بيع جديد
      </Button>
    </div>
  );
};
