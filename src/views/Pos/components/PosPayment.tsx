import React from "react";
import { CheckCircle2, NotebookPen, Split, X } from "lucide-react";
import { Button, IconButton } from "../../../components/ui/Button";
import { Input } from "../../../components/ui/Field";
import { POS_PAYMENT_METHOD_LABELS } from "../../../config/posSale";
import { formatCurrency } from "../../../utils/formatters";
import type { PosSaleState } from "../hooks/usePosSale";

/**
 * Payment methods (one or split), cash received, on-account remainder, and "إتمام البيع".
 * A cash customer's extra cash is change to hand back (only the invoice amount is recorded); a registered
 * customer's excess or shortfall is confirmed in `PosSettlementDialog`.
 */
export const PosPayment: React.FC<{ pos: PosSaleState; bare?: boolean }> = ({
  pos,
  bare = false,
}) => {
  const methods = pos.settings.paymentMethods;
  const hasCash = pos.rows.some((r) => r.method === "cash");
  const canCredit = !pos.isCash && pos.settings.allowCredit && pos.can.credit;
  const disabled = pos.cart.length === 0 || pos.saving || !pos.can.sell;

  return (
    <div
      className={`space-y-3 ${bare ? "" : "border-t border-border-subtle pt-3"}`}
    >
      {pos.rows.map((row, i) => (
        <div key={row.id} className="space-y-1.5">
          <div
            className="flex flex-wrap gap-1.5"
            role="radiogroup"
            aria-label={`طريقة الدفع ${i + 1}`}
          >
            {methods.map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={row.method === m}
                onClick={() => pos.setRowMethod(row.id, m)}
                className={`px-3 py-1.5 rounded-control text-sm font-semibold border transition-colors ${
                  row.method === m
                    ? "bg-brand-primary text-white border-brand-primary"
                    : "bg-surface-card text-ink border-border-subtle hover:border-brand-primary"
                }`}
              >
                {POS_PAYMENT_METHOD_LABELS[m]}
              </button>
            ))}
            {pos.rows.length > 1 && (
              <IconButton
                icon={X}
                label="حذف طريقة الدفع"
                size="sm"
                onClick={() => pos.removeRow(row.id)}
              />
            )}
          </div>
          {(pos.rows.length > 1 || canCredit) && (
            <label className="flex items-center gap-2 text-sm">
              <span className="text-ink-muted w-16">المبلغ</span>
              <Input
                inputMode="decimal"
                className="w-32 tabular-nums text-center"
                placeholder={row.value.toFixed(3)}
                value={row.amount ?? ""}
                onChange={(e) =>
                  pos.setRowAmount(
                    row.id,
                    e.target.value === "" ? null : e.target.value,
                  )
                }
              />
            </label>
          )}
        </div>
      ))}

      {canCredit && pos.cart.length > 0 && pos.paid > 0 && (
        <Button
          size="sm"
          variant="ghost"
          icon={NotebookPen}
          onClick={pos.payNothingNow}
        >
          كله على الحساب
        </Button>
      )}

      {methods.length > 1 && pos.rows.length < methods.length && (
        <Button
          size="sm"
          variant="ghost"
          icon={Split}
          onClick={pos.splitPayment}
          disabled={pos.cart.length === 0}
        >
          تقسيم الدفع
        </Button>
      )}

      {hasCash && (
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <label className="flex items-center gap-2">
            <span className="text-ink-muted w-16">المستلم</span>
            <Input
              inputMode="decimal"
              id="pos-received"
              aria-label="المبلغ المستلم من الزبون"
              className={`w-32 tabular-nums text-center ${pos.receivedShort ? "border-danger-ink" : ""}`}
              placeholder="اختياري"
              value={pos.received}
              onChange={(e) => pos.setReceived(e.target.value)}
            />
          </label>
          {pos.cashChange > 0 && (
            <span className="font-bold text-success-ink tabular-nums">
              الباقي للزبون: {formatCurrency(pos.cashChange)}
            </span>
          )}
          {!pos.isCash && pos.handedDiff > 0.0005 && (
            <span className="font-bold text-warning-ink tabular-nums">
              زيادة: {formatCurrency(pos.handedDiff)}
            </span>
          )}
        </div>
      )}

      {pos.onAccount > 0.0005 && pos.cart.length > 0 && (
        <p className="text-sm text-warning-ink">
          {canCredit ? "على الحساب" : "غير مدفوع"}:{" "}
          <span className="font-bold tabular-nums">
            {formatCurrency(pos.onAccount)}
          </span>
        </p>
      )}

      {pos.violation && (
        <p className="text-sm text-danger-ink" role="alert">
          {pos.violation.message}
        </p>
      )}

      <Button
        size="lg"
        fullWidth
        icon={CheckCircle2}
        loading={pos.saving}
        disabled={disabled}
        onClick={() => void pos.complete()}
        title={!pos.can.sell ? "لا تملك صلاحية إتمام البيع" : "F9"}
      >
        إتمام البيع · {formatCurrency(pos.totals.netTotal)}
      </Button>
    </div>
  );
};
