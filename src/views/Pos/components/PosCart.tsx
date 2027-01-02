import React, { useState } from "react";
import {
  Minus,
  NotebookPen,
  Plus,
  ShoppingCart,
  Trash2,
} from "lucide-react";
import { IconButton } from "../../../components/ui/Button";
import { Input, MultilineInput, Select } from "../../../components/ui/Field";
import { measureModeForUnit } from "../../../config/linePricing";
import { formatCurrency } from "../../../utils/formatters";
import { InvoiceLinePricingControls } from "../../Invoices/InvoiceEditor/components/InvoiceLinePricingControls";
import type { PosSaleState } from "../hooks/usePosSale";
import { lineTotal } from "../posCart";
import { OverStockNotice } from "../../Inventory/OverStockNotice";

/** Cart lines with quantity, price (by permission), grade and measured pieces, then totals and discount. */
export const PosCart: React.FC<{ pos: PosSaleState }> = ({ pos }) => {
  // Lines whose note field was opened; one with text stays visible.
  const [noteKeys, setNoteKeys] = useState<string[]>([]);
  const num = "tabular-nums text-center text-sm px-1";
  return (
    <div className="flex flex-col min-h-0">
      <div className="flex items-center gap-2 mb-2">
        <ShoppingCart
          className="w-5 h-5 text-brand-primary"
          aria-hidden="true"
        />
        <h2 className="font-bold text-ink">السلة</h2>
        <span className="text-xs text-ink-muted">({pos.cart.length})</span>
      </div>

      {pos.cart.length === 0 ? (
        <p className="text-sm text-ink-muted text-center py-8 border border-dashed border-border-subtle rounded-card">
          اضغط زراً أو ابحث لإضافة بند.
        </p>
      ) : (
        <ul className="divide-y divide-border-subtle overflow-y-auto max-h-[42vh] -mx-1 px-1">
          {pos.cart.map((line) => {
            const mat =
              line.kind === "material"
                ? pos.materials.find(
                    (m) => String(m.id) === String(line.materialId),
                  )
                : undefined;
            const measured =
              Boolean(measureModeForUnit(line.unit, line.unitCode)) &&
              line.kind === "material";
            const priceLocked = line.kind !== "custom" && !pos.can.editPrice;
            const qty = Number(line.requestedQty) || 0;
            return (
              <li
                key={line.key}
                className="py-2"
                aria-label={line.desc || "بند"}
              >
                <div className="flex items-start gap-2">
                  <div className="flex-1 min-w-0">
                    {line.kind === "custom" ? (
                      <MultilineInput
                        aria-label="اسم البند"
                        placeholder="اسم البند"
                        className="text-sm font-semibold"
                        value={line.desc || ""}
                        onChange={(e) =>
                          pos.updateLine(line.key, { desc: e.target.value })
                        }
                      />
                    ) : (
                      <p className="font-semibold text-ink text-sm line-clamp-2">
                        {line.desc}
                      </p>
                    )}
                    {line.serialNumber && (
                      <p className="text-xs text-ink-muted tabular-nums">
                        {line.serialNumber}
                      </p>
                    )}
                  </div>
                  <span className="font-bold text-ink tabular-nums text-sm pt-1.5">
                    {formatCurrency(lineTotal(line))}
                  </span>
                  <IconButton
                    icon={Trash2}
                    label={`حذف ${line.desc || "البند"}`}
                    size="sm"
                    onClick={() => pos.removeLine(line.key)}
                  />
                </div>
                <div className="flex flex-wrap items-center gap-2 mt-1.5">
                  {line.kind === "product" && line.available === undefined ? (
                    <span className="text-xs text-ink-muted">الكمية 1</span>
                  ) : (
                    <div className="flex items-center gap-1">
                      <IconButton
                        icon={Minus}
                        label="إنقاص الكمية"
                        size="sm"
                        variant="soft"
                        disabled={qty <= 1}
                        onClick={() =>
                          pos.updateLine(line.key, {
                            requestedQty: Math.max(1, qty - 1),
                          })
                        }
                      />
                      <Input
                        aria-label="الكمية"
                        inputMode="decimal"
                        className={`w-16 ${num}`}
                        value={line.requestedQty ?? ""}
                        onChange={(e) =>
                          pos.updateLine(line.key, {
                            requestedQty: e.target.value as unknown as number,
                          })
                        }
                      />
                      <IconButton
                        icon={Plus}
                        label="زيادة الكمية"
                        size="sm"
                        variant="soft"
                        disabled={
                          line.available !== undefined && qty >= line.available
                        }
                        onClick={() =>
                          pos.updateLine(line.key, { requestedQty: qty + 1 })
                        }
                      />
                      <span className="text-xs text-ink-muted">
                        {line.unit}
                      </span>
                      {line.available !== undefined && (
                        <span
                          className={`text-xs ${qty > line.available ? "text-danger-ink font-bold" : "text-ink-muted"}`}
                        >
                          الجاهز {line.available}
                        </span>
                      )}
                    </div>
                  )}
                  <span className="text-xs text-ink-muted">×</span>
                  <Input
                    aria-label="سعر الوحدة"
                    inputMode="decimal"
                    className={`w-24 ${num}`}
                    disabled={priceLocked}
                    title={priceLocked ? "تعديل السعر يحتاج صلاحية" : undefined}
                    value={line.sellPrice ?? ""}
                    onChange={(e) =>
                      pos.updateLine(line.key, {
                        sellPrice: e.target.value as unknown as number,
                      })
                    }
                  />
                  {!line.notes && !noteKeys.includes(line.key) && (
                    <IconButton
                      icon={NotebookPen}
                      label="إضافة ملاحظة للبند"
                      size="sm"
                      onClick={() => setNoteKeys((k) => [...k, line.key])}
                    />
                  )}
                </div>
                {(line.notes || noteKeys.includes(line.key)) && (
                  <MultilineInput
                    aria-label="ملاحظة البند"
                    placeholder="ملاحظة تظهر في الفاتورة"
                    className="mt-1.5 text-sm"
                    maxLength={500}
                    value={line.notes ?? ""}
                    onChange={(e) =>
                      pos.updateLine(line.key, { notes: e.target.value })
                    }
                  />
                )}
                {(mat || measured) && line.kind === "material" && (
                  <InvoiceLinePricingControls
                    item={line}
                    material={mat}
                    onPatch={(patch) => pos.updateLine(line.key, patch)}
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}

      <OverStockNotice lines={pos.cart} warehouseId={pos.warehouseId} className="mt-3" />

      <dl className="mt-3 space-y-1.5 text-sm border-t border-border-subtle pt-3">
        <div className="flex justify-between">
          <dt className="text-ink-muted">الإجمالي</dt>
          <dd className="tabular-nums font-semibold">
            {formatCurrency(pos.totals.subtotal)}
          </dd>
        </div>
        <div className="flex justify-between items-center gap-2">
          <dt className="text-ink-muted">خصم</dt>
          <dd className="flex items-center gap-1">
            <Select
              aria-label="نوع الخصم"
              className="w-24 text-xs"
              value={pos.discountType}
              onChange={(e) =>
                pos.setDiscountType(e.target.value as "percent" | "fixed")
              }
            >
              <option value="fixed">مبلغ</option>
              <option value="percent">%</option>
            </Select>
            <Input
              aria-label="قيمة الخصم"
              inputMode="decimal"
              className={`w-20 ${num}`}
              placeholder="0"
              value={pos.discountValue}
              onChange={(e) => pos.setDiscountValue(e.target.value)}
            />
            {pos.totals.discount > 0 && (
              <span className="tabular-nums text-danger-ink text-xs">
                -{formatCurrency(pos.totals.discount)}
              </span>
            )}
          </dd>
        </div>
        <div className="flex justify-between text-lg font-black text-ink">
          <dt>الصافي</dt>
          <dd className="tabular-nums">
            {formatCurrency(pos.totals.netTotal)}
          </dd>
        </div>
      </dl>
    </div>
  );
};
