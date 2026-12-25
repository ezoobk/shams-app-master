import React, { useEffect, useRef, useState } from "react";
import {
  BarChart3,
  LayoutGrid,
  MonitorSmartphone,
  Wallet,
  Zap,
} from "lucide-react";
import { Button, IconButton } from "../../components/ui/Button";
import { Modal } from "../../components/ui/Modal";
import { PageContainer } from "../../components/ui/PageContainer";
import { PageHeader } from "../../components/ui/PageHeader";
import { useCompactViewport } from "../../hooks/useCompactViewport";
import { formatCurrency } from "../../utils/formatters";
import { usePosSale } from "./hooks/usePosSale";
import { PosBoard } from "./components/PosBoard";
import { PosCart } from "./components/PosCart";
import { PosCustomerBar } from "./components/PosCustomerBar";
import { PosDaySummaryModal } from "./components/PosDaySummaryModal";
import { PosDeviceModal } from "./components/PosDeviceModal";
import { PosLayoutEditor } from "./components/PosLayoutEditor";
import { PosPayment } from "./components/PosPayment";
import { PosReceiptPanel } from "./components/PosReceiptPanel";
import { PosSettlementDialog } from "./components/PosSettlementDialog";
import { PosSuccessPanel } from "./components/PosSuccessPanel";

/**
 * Quick sale (البيع السريع): customer, items and payment on one screen, producing a final invoice and
 * its receipt vouchers in one server transaction. Design: docs/design/quick-sale-pos.md
 */
export const PosView: React.FC = () => {
  const pos = usePosSale();
  const compact = useCompactViewport(false);
  const [arranging, setArranging] = useState(false);
  const [panel, setPanel] = useState<"pay" | "summary" | "device" | null>(null);

  const inDialog = pos.settings.paymentPlacement === "dialog";
  const cartEmpty = pos.cart.length === 0;
  const paying = inDialog && panel === "pay" && !cartEmpty;
  const receipt = pos.settings.afterSale === "stay" ? pos.lastSale : null;

  // A saved sale empties the cart: the payment dialog must not come back with the next sale's first line.
  useEffect(() => {
    if (cartEmpty) setPanel((p) => (p === "pay" ? null : p));
  }, [cartEmpty]);

  // F9 pays, F2 searches, F4 goes to the cash received; not while another dialog is open.
  const onKeyRef = useRef<(e: KeyboardEvent) => void>(() => {});
  onKeyRef.current = (e) => {
    if (arranging || !["F2", "F4", "F9"].includes(e.key)) return;
    if (e.altKey || e.ctrlKey || e.metaKey) return;
    e.preventDefault();
    if (pos.pendingSettlement) return;
    if (!paying && document.querySelector('[aria-modal="true"]')) return;
    if (e.key === "F9") {
      if (!inDialog || paying) void pos.complete();
      else if (!cartEmpty) setPanel("pay");
      return;
    }
    document
      .getElementById(e.key === "F2" ? "pos-search" : "pos-received")
      ?.focus();
  };
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => onKeyRef.current(e);
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, []);

  if (arranging) {
    return (
      <PageContainer>
        <PageHeader
          title="تنسيق لوحة البيع"
          subtitle="الصفحات والأزرار والإعدادات كما سيراها الكاشير"
          icon={LayoutGrid}
        />
        <PosLayoutEditor pos={pos} onClose={() => setArranging(false)} />
      </PageContainer>
    );
  }

  const board = <PosBoard pos={pos} compact={compact} />;
  const side = (
    <aside
      aria-label="السلة والدفع"
      data-guide="pos-cart"
      className="bg-surface-card border border-border-subtle rounded-card shadow-card p-4 flex flex-col gap-1 lg:sticky lg:top-4"
    >
      {receipt ? (
        <PosReceiptPanel pos={pos} sale={receipt} />
      ) : (
        <>
          <PosCart pos={pos} />
          {inDialog ? (
            <Button
              size="lg"
              fullWidth
              className="mt-3"
              icon={Wallet}
              disabled={cartEmpty || !pos.can.sell}
              title="F9"
              onClick={() => setPanel("pay")}
            >
              الدفع · {formatCurrency(pos.totals.netTotal)}
            </Button>
          ) : (
            <PosPayment pos={pos} />
          )}
        </>
      )}
    </aside>
  );
  const cartFirst = pos.settings.cartSide === "start";

  return (
    <PageContainer>
      <PageHeader
        title="البيع السريع"
        subtitle={
          pos.layout
            ? `اللوحة: ${pos.layout.name}`
            : "عميل ثم بنود ثم دفع، في شاشة واحدة"
        }
        icon={Zap}
        actions={
          <>
            {pos.can.summary && (
              <Button
                variant="secondary"
                icon={BarChart3}
                data-guide="pos-summary"
                onClick={() => setPanel("summary")}
              >
                ملخص اليوم
              </Button>
            )}
            {pos.can.configure && (
              <Button
                variant="secondary"
                icon={LayoutGrid}
                disabled={pos.layoutsLoading}
                onClick={() => setArranging(true)}
              >
                تنسيق اللوحة
              </Button>
            )}
            <IconButton
              variant="secondary"
              icon={MonitorSmartphone}
              label="إعدادات هذا الجهاز"
              onClick={() => setPanel("device")}
            />
          </>
        }
      />
      <div className="space-y-3">
        <PosCustomerBar pos={pos} />
        {!receipt && <PosSuccessPanel pos={pos} />}
        {/* In reading order: the cart at the start (right in Arabic) or at the end (left). */}
        {/* Side by side once the content area (not the window) fits a usable board next to the cart. */}
        <div className="@container">
          <div
            className={`grid gap-4 items-start ${
              cartFirst
                ? "@min-[600px]:grid-cols-[minmax(280px,360px)_minmax(0,1fr)] @min-[1000px]:grid-cols-[minmax(340px,420px)_minmax(0,1fr)]"
                : "@min-[600px]:grid-cols-[minmax(0,1fr)_minmax(280px,360px)] @min-[1000px]:grid-cols-[minmax(0,1fr)_minmax(340px,420px)]"
            }`}
          >
            {cartFirst ? (
              <>
                {side}
                {board}
              </>
            ) : (
              <>
                {board}
                {side}
              </>
            )}
          </div>
        </div>
        {!compact && (
          <p className="text-xs text-ink-muted">
            اختصارات: F2 البحث (Enter يضيف أول نتيجة) · F4 المبلغ المستلم · F9{" "}
            {inDialog ? "الدفع ثم إتمام البيع" : "إتمام البيع"}
          </p>
        )}
      </div>
      {paying && (
        <Modal
          isOpen
          onClose={() => {
            if (!pos.saving) setPanel(null);
          }}
          title="الدفع"
          description={`الصافي ${formatCurrency(pos.totals.netTotal)}`}
        >
          <PosPayment pos={pos} bare />
        </Modal>
      )}
      {panel === "summary" && (
        <PosDaySummaryModal onClose={() => setPanel(null)} />
      )}
      {panel === "device" && (
        <PosDeviceModal pos={pos} onClose={() => setPanel(null)} />
      )}
      <PosSettlementDialog pos={pos} />
    </PageContainer>
  );
};
