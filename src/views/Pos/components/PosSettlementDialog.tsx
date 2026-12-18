import React from "react";
import { Modal } from "../../../components/ui/Modal";
import { Button } from "../../../components/ui/Button";
import { formatCurrency } from "../../../utils/formatters";
import type { PosSaleState } from "../hooks/usePosSale";

/**
 * Confirms, before the sale is saved, an amount that does not match the invoice:
 * - a registered customer's excess (credit on their account, or change) or shortfall (debt on their account);
 * - a cash customer's change as large as the invoice itself, most likely a typing slip.
 */
export const PosSettlementDialog: React.FC<{ pos: PosSaleState }> = ({
  pos,
}) => {
  const pending = pos.pendingSettlement;
  const close = () => pos.setPendingSettlement(null);
  if (!pending) return null;
  const name = pos.customer?.name || "العميل";
  const net = formatCurrency(pos.totals.netTotal);
  const handed = formatCurrency(pending.handed);
  const amount = formatCurrency(pending.amount);
  const { kind } = pending;

  const title =
    kind === "change"
      ? "الباقي للزبون كبير"
      : kind === "over"
        ? "المستلم أكثر من قيمة الفاتورة"
        : "المستلم أقل من قيمة الفاتورة";

  return (
    <Modal
      isOpen
      onClose={close}
      role="alertdialog"
      size="sm"
      title={title}
      footer={
        <>
          <Button variant="secondary" onClick={close} data-autofocus>
            {kind === "change" ? "تعديل المبلغ" : "رجوع"}
          </Button>
          {kind === "over" && pending.changeBack > 0 && (
            <Button
              variant="secondary"
              onClick={() => void pos.complete("change")}
            >
              أعد {formatCurrency(pending.changeBack)} للزبون
            </Button>
          )}
          <Button
            onClick={() =>
              void pos.complete(
                kind === "over" ? "credit" : kind === "under" ? "debt" : "change",
              )
            }
          >
            {kind === "change"
              ? `أعدت ${amount}، أتمّ البيع`
              : kind === "over"
                ? "سجّل الزيادة في حسابه"
                : "سجّل الباقي على حسابه"}
          </Button>
        </>
      }
    >
      <div className="space-y-3 text-sm leading-relaxed">
        <p>
          المستلم <b className="tabular-nums">{handed}</b> وقيمة الفاتورة{" "}
          <b className="tabular-nums">{net}</b>.
        </p>
        {kind === "change" && (
          <>
            <p>
              أعد للزبون <b className="tabular-nums">{amount}</b>. تأكد من
              المبلغ المكتوب، فقد يكون خطأ في الكتابة.
            </p>
            <p className="text-ink-muted">
              الزبون النقدي ليس له حساب: يُسجَّل في الحسابات قيمة الفاتورة فقط،
              ولا يُحفظ أي مبلغ زائد.
            </p>
          </>
        )}
        {kind === "over" && (
          <>
            <p>
              عند تسجيل الزيادة: يُحفظ المبلغ كله في كشف حساب {name}، فالزيادة{" "}
              <b className="tabular-nums">{amount}</b> تسدّد ديونه السابقة إن
              وُجدت، وما يبقى رصيد له يُخصم تلقائياً من فواتيره القادمة.
            </p>
            {pending.changeBack > 0 && (
              <p className="text-ink-muted">
                أو أعد الزيادة له نقداً، فتُسجَّل قيمة الفاتورة فقط.
              </p>
            )}
          </>
        )}
        {kind === "under" && (
          <p>
            المتبقي <b className="tabular-nums">{amount}</b> يُسجَّل ديناً على{" "}
            {name} في كشف حسابه، ويُسدَّد لاحقاً بسند قبض.
          </p>
        )}
      </div>
    </Modal>
  );
};
