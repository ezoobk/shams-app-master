import { activeMaterials } from "../../../config/materialDetails";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { createPosSale } from "../../../api/posApi";
import { executeThermalPrintWithFallback } from "../../../api/printBridgeApi";
import { buildThermalReceiptData } from "../../../components/print/thermalPrintUtils";
import { resolveIndustryKey } from "../../../config/industryProfiles";
import { suggestedServicesPage } from "../../../config/posBoards";
import {
  checkPosSaleRules,
  computePosTotals,
  normalizePosSettings,
  POS_CASH_CUSTOMER_NAME,
  resolvePosLayoutForUser,
  settlePosPayment,
  type PosLayout,
  type PosPaymentMethod,
} from "../../../config/posSale";
import { useAuditLog } from "../../../context/AuditLogContext";
import { useAuth } from "../../../context/AuthContext";
import { useCustomers } from "../../../context/CustomersContext";
import { useInventory } from "../../../context/InventoryContext";
import { useInvoices } from "../../../context/InvoicesContext";
import { useMaterials } from "../../../context/MaterialsContext";
import { usePrint } from "../../../context/PrintContext";
import { useSettings } from "../../../context/SettingsContext";
import { useToast } from "../../../context/ToastContext";
import { useWorkOrders } from "../../../context/WorkOrdersContext";
import { notifyPaymentTablesChanged } from "../../../api/paymentsApi";
import { useDatabaseCollection } from "../../../hooks/useDatabaseCollection";
import type { Invoice } from "../../../types";
import {
  addToCart,
  catalogPrice,
  defaultBoardPages,
  newClientSaleId,
  patchLine,
  sellableProducts,
  toSaleLines,
  toSalePayments,
  type CartLine,
} from "../posCart";
import {
  applyPosDevice,
  loadPosDevice,
  savePosDevice,
  type PosDeviceSettings,
} from "../posDevice";

/** One payment row; `amount: null` follows whatever the other rows leave of the net total. */
export interface PaymentRow {
  id: string;
  method: PosPaymentMethod;
  amount: string | null;
}

/** A registered customer handed more or less than the invoice: the cashier confirms what happens next. */
export interface PendingSettlement {
  /** "change": a cash customer's change is unusually large and is confirmed before the sale. */
  kind: "over" | "under" | "change";
  handed: number;
  /** Size of the excess or the shortfall. */
  amount: number;
  /** Part of the excess that can be handed back as change instead of kept as credit. */
  changeBack: number;
}

export interface CompletedSale {
  invoice: Invoice;
  paid: number;
  change: number;
}

const round3 = (n: number) => Math.round(n * 1000) / 1000;

/** State and actions of the quick sale screen (docs/design/quick-sale-pos.md). */
export function usePosSale() {
  const { currentUser, hasPermission } = useAuth();
  const { masterMaterials } = useMaterials();
  const offeredMaterials = useMemo(
    () => activeMaterials(masterMaterials),
    [masterMaterials],
  );
  const { invoices } = useInvoices();
  const { workOrders } = useWorkOrders();
  const { customers } = useCustomers();
  const { setPrintData } = usePrint();
  const { logActivity } = useAuditLog();
  const { appSettings } = useSettings();
  const toast = useToast();
  const [layouts, setLayouts, layoutsLoading] = useDatabaseCollection<
    PosLayout & { id: string }
  >("pos_layouts", []);

  const can = useMemo(
    () => ({
      sell: hasPermission("pos", "sell"),
      editPrice: hasPermission("pos", "edit_price"),
      discount: hasPermission("pos", "discount"),
      credit: hasPermission("pos", "credit"),
      summary: hasPermission("pos", "summary"),
      configure: hasPermission("pos", "configure"),
    }),
    [hasPermission],
  );

  const layout = useMemo(
    () => resolvePosLayoutForUser(layouts, currentUser?.id),
    [layouts, currentUser?.id],
  );
  const [device, setDeviceState] = useState<PosDeviceSettings>(loadPosDevice);
  const setDevice = useCallback((next: PosDeviceSettings) => {
    savePosDevice(next);
    setDeviceState(next);
  }, []);
  // A warehouse stopped after this device chose it: back to the main one.
  const { state: stock, severalWarehouses } = useInventory();
  const warehouseId = severalWarehouses
    ? (stock?.warehouses.find((w) => w.isActive && w.id === device.warehouseId) ??
        stock?.warehouses.find((w) => w.isDefault))?.id ?? null
    : null;
  const settings = useMemo(
    () => applyPosDevice(normalizePosSettings(layout?.settings), device),
    [layout, device],
  );
  const products = useMemo(
    () => sellableProducts(workOrders, invoices),
    [workOrders, invoices],
  );
  // Before the company arranges a board: its most sold materials, and its activity's usual services.
  const suggestedPages = useMemo(
    () =>
      defaultBoardPages(
        offeredMaterials,
        invoices,
        products.length > 0,
        suggestedServicesPage(resolveIndustryKey(appSettings.industry)),
      ),
    [offeredMaterials, invoices, products.length, appSettings.industry],
  );
  const pages = layout?.pages?.length ? layout.pages : suggestedPages;

  const [cart, setCart] = useState<CartLine[]>([]);
  const [customerId, setCustomerId] = useState("");
  const [cashName, setCashName] = useState("");
  const [cashPhone, setCashPhone] = useState("");
  const [discountType, setDiscountType] = useState<"percent" | "fixed">(
    "fixed",
  );
  const [discountValue, setDiscountValue] = useState("");
  const [notes, setNotes] = useState("");
  const [rows, setRows] = useState<PaymentRow[]>(() => [
    { id: "p0", method: settings.defaultPaymentMethod, amount: null },
  ]);
  const [received, setReceived] = useState("");
  const [saving, setSaving] = useState(false);
  const [lastSale, setLastSale] = useState<CompletedSale | null>(null);
  const saleIdRef = useRef(newClientSaleId());

  // A layout loaded after the first render brings its default payment method.
  const defaultMethodRef = useRef(settings.defaultPaymentMethod);
  useEffect(() => {
    if (defaultMethodRef.current === settings.defaultPaymentMethod) return;
    defaultMethodRef.current = settings.defaultPaymentMethod;
    setRows((prev) =>
      prev.length === 1 && prev[0].amount === null
        ? [{ ...prev[0], method: settings.defaultPaymentMethod }]
        : prev,
    );
  }, [settings.defaultPaymentMethod]);

  const customer = customerId
    ? customers.find((c) => c.id === customerId)
    : undefined;
  const isCash = !customer;
  const totals = useMemo(
    () =>
      computePosTotals(
        toSaleLines(cart),
        discountType,
        Number(discountValue) || 0,
      ),
    [cart, discountType, discountValue],
  );

  const effectiveRows = useMemo(() => {
    const fixed = rows.reduce(
      (s, r) => s + (r.amount === null ? 0 : Number(r.amount) || 0),
      0,
    );
    return rows.map((r) => ({
      ...r,
      value:
        r.amount === null
          ? round3(Math.max(0, totals.netTotal - fixed))
          : round3(Number(r.amount) || 0),
    }));
  }, [rows, totals.netTotal]);
  const paid = round3(effectiveRows.reduce((s, r) => s + r.value, 0));
  const onAccount = round3(Math.max(0, totals.netTotal - paid));
  const cashPaid = round3(
    effectiveRows
      .filter((r) => r.method === "cash")
      .reduce((s, r) => s + r.value, 0),
  );
  // What the customer actually handed: the cash part is the amount received when one is typed.
  const settlement = useMemo(
    () =>
      settlePosPayment(
        toSalePayments(
          effectiveRows.map((r) => ({ method: r.method, amount: r.value })),
        ),
        totals.netTotal,
        received.trim() === "" ? null : Number(received) || 0,
      ),
    [effectiveRows, totals.netTotal, received],
  );
  const handedDiff = cart.length === 0 ? 0 : settlement.diff;
  // A cash customer has no account: cash handed above the invoice is change to give back, never recorded,
  // so no unexplained excess reaches the books. Only an excess from the cash received can be change.
  const cashChange =
    isCash && settlement.changeBack > 0 && settlement.diff - settlement.changeBack <= 0.0005
      ? settlement.changeBack
      : 0;
  const withoutChange = (amount: number) =>
    settlement.payments
      .map((p) =>
        p.method === "cash" ? { ...p, amount: round3(p.amount - amount) } : p,
      )
      .filter((p) => p.amount > 0.0005);
  const rulePayments = cashChange > 0 ? withoutChange(cashChange) : settlement.payments;
  const receivedShort =
    received.trim() !== "" &&
    cashPaid > 0 &&
    (Number(received) || 0) < cashPaid - 0.0005;
  const [pendingSettlement, setPendingSettlement] =
    useState<PendingSettlement | null>(null);

  const violation = useMemo(
    () =>
      cart.length === 0
        ? null
        : checkPosSaleRules({
            input: {
              lines: toSaleLines(cart),
              payments: rulePayments,
              customer: { id: customer?.id ?? null },
              discountType,
              discountValue: Number(discountValue) || 0,
            },
            totals,
            settings,
            can,
            batchLines: cart.map((l) => l.batchQty != null),
            catalogPrices: cart.map((l) =>
              catalogPrice(l, masterMaterials, products),
            ),
          }),
    [
      cart,
      rulePayments,
      customer,
      discountType,
      discountValue,
      totals,
      settings,
      can,
      masterMaterials,
      products,
    ],
  );

  const addLine = useCallback((line: CartLine) => {
    setLastSale(null);
    setCart((prev) => addToCart(prev, line));
  }, []);
  const updateLine = useCallback((key: string, patch: Partial<CartLine>) => {
    setCart((prev) =>
      prev.map((l) => (l.key === key ? patchLine(l, patch) : l)),
    );
  }, []);
  const removeLine = useCallback(
    (key: string) => setCart((prev) => prev.filter((l) => l.key !== key)),
    [],
  );

  const setRowMethod = (id: string, method: PosPaymentMethod) =>
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, method } : r)));
  const setRowAmount = (id: string, amount: string | null) =>
    setRows((prev) => prev.map((r) => (r.id === id ? { ...r, amount } : r)));
  const splitPayment = () =>
    setRows((prev) => {
      const used = new Set(prev.map((r) => r.method));
      const method =
        settings.paymentMethods.find((m) => !used.has(m)) ??
        settings.paymentMethods[0];
      // The new row takes the rest; earlier rows keep what they show now.
      const frozen = prev.map((r) => ({
        ...r,
        amount:
          r.amount ??
          String(effectiveRows.find((e) => e.id === r.id)?.value ?? 0),
      }));
      return [...frozen, { id: `p${Date.now()}`, method, amount: null }];
    });
  const removeRow = (id: string) =>
    setRows((prev) => {
      const next = prev.filter((r) => r.id !== id);
      return next.length === 1 ? [{ ...next[0], amount: null }] : next;
    });

  /** Leaves the whole sale on the registered customer's account. */
  const payNothingNow = () =>
    setRows((prev) => [{ ...prev[0], amount: "0" }]);

  const resetSale = useCallback(() => {
    setPendingSettlement(null);
    setCart([]);
    setCustomerId("");
    setCashName("");
    setCashPhone("");
    setDiscountType("fixed");
    setDiscountValue("");
    setNotes("");
    setRows([
      { id: "p0", method: settings.defaultPaymentMethod, amount: null },
    ]);
    setReceived("");
    saleIdRef.current = newClientSaleId();
  }, [settings.defaultPaymentMethod]);

  const printReceipt = useCallback(
    (invoice: Invoice, direct = false) => {
      const left = round3(
        (Number(invoice.netTotal) || 0) - (Number(invoice.paidAmount) || 0),
      );
      const data = {
        ...invoice,
        // The receipt itself shows only the net total, so an on-account sale says what was paid.
        notes: [
          invoice.notes,
          left > 0.0005
            ? `المدفوع ${(Number(invoice.paidAmount) || 0).toFixed(3)} والباقي على الحساب ${left.toFixed(3)}`
            : "",
        ]
          .filter(Boolean)
          .join("\n"),
        terms:
          invoice.terms ||
          (settings.receiptFormat === "a4" ? settings.receiptFooter : ""),
        receiptFooter: settings.receiptFooter,
      };
      if (direct && settings.receiptFormat === "thermal_80mm") {
        executeThermalPrintWithFallback(
          buildThermalReceiptData(data, appSettings),
        )
          .then((r) => {
            if (r.method === "browser_fallback" && r.notice)
              toast.warning(r.notice);
          })
          .catch(() =>
            toast.error("تعذرت طباعة الإيصال. استخدم زر طباعة الإيصال."),
          );
        return;
      }
      setPrintData({
        type: "INVOICE",
        data,
        printMode: settings.receiptFormat,
      });
    },
    [
      setPrintData,
      settings.receiptFormat,
      settings.receiptFooter,
      appSettings,
      toast,
    ],
  );

  /**
   * `choice` answers the confirmation a registered customer's excess or shortfall needs:
   * "credit" keeps the excess on their account, "change" hands it back, "debt" leaves the shortfall on account.
   */
  const complete = async (choice?: "credit" | "change" | "debt") => {
    if (saving || cart.length === 0) return;
    if (!can.sell) {
      toast.error("لا تملك صلاحية إتمام البيع.");
      return;
    }
    if (violation) {
      toast.error(violation.message);
      return;
    }
    const { diff, changeBack } = settlement;
    // Change as large as the invoice itself is most likely a typing slip (3000 for 12): confirm it first.
    if (cashChange > 0 && cashChange >= totals.netTotal - 0.0005 && !choice) {
      setPendingSettlement({
        kind: "change",
        handed: settlement.handed,
        amount: cashChange,
        changeBack: cashChange,
      });
      return;
    }
    if (!isCash && Math.abs(diff) > 0.0005 && !choice) {
      setPendingSettlement({
        kind: diff > 0 ? "over" : "under",
        handed: settlement.handed,
        amount: Math.abs(diff),
        changeBack,
      });
      return;
    }
    setPendingSettlement(null);
    // Handing the excess back records the invoice amount only, as before.
    const change = cashChange > 0 ? cashChange : choice === "change" ? changeBack : 0;
    const payments = change > 0 ? withoutChange(change) : settlement.payments;
    const paidNow = round3(payments.reduce((s, p) => s + p.amount, 0));
    setSaving(true);
    const res = await createPosSale({
      clientSaleId: saleIdRef.current,
      customer: isCash
        ? { name: cashName || null, phone: cashPhone || null }
        : { id: customer!.id },
      lines: toSaleLines(cart),
      discountType,
      discountValue: Number(discountValue) || 0,
      payments,
      notes: notes || null,
      warehouseId,
    });
    setSaving(false);
    if (!res.success || !res.data) {
      // The same sale id is kept, so trying again after a dropped connection cannot sell twice.
      toast.error(res.error || "تعذر إتمام البيع.");
      return;
    }
    const invoice = {
      ...res.data.invoice,
      source: res.data.invoice.source ?? "pos",
    } as Invoice;
    // The server saved the invoice; reload it instead of writing it again (a cashier may not write invoices).
    notifyPaymentTablesChanged("customer");
    if (!res.data.duplicate) {
      void logActivity({
        actionType: "create",
        entityType: "invoice",
        entityId: invoice.id,
        targetCollection: "invoices",
        title: `بيع سريع: ${invoice.id}`,
        details: `${invoice.customerName || POS_CASH_CUSTOMER_NAME} — ${totals.netTotal.toFixed(3)} (مدفوع ${paidNow.toFixed(3)})`,
      });
    }
    const { duplicate } = res.data;
    setLastSale({
      invoice,
      paid: duplicate ? Number(invoice.paidAmount) || 0 : paidNow,
      change: duplicate ? 0 : change,
    });
    if (!duplicate) toast.success(`تم البيع: ${invoice.id}`);
    else if (Math.abs(Number(invoice.netTotal) - totals.netTotal) > 0.0005)
      // The first attempt was saved, then the cart was changed before trying again.
      toast.warning(
        `حُفظ البيع الأول برقم ${invoice.id} قبل تعديل السلة. راجع الفاتورة، وأضف الفرق في بيع جديد.`,
      );
    else toast.success(`هذا البيع محفوظ مسبقاً برقم ${invoice.id}.`);
    if (settings.receiptPrint === "auto") printReceipt(invoice, true);
    // Always a fresh cart and sale id; "stay" only keeps the receipt on screen until the next sale starts.
    resetSale();
  };

  return {
    can,
    layouts,
    setLayouts,
    layoutsLoading,
    layout,
    settings,
    device,
    setDevice,
    warehouseId,
    pages,
    suggestedPages,
    products: products.filter(
      (p) => !cart.some((l) => l.serialNumber === p.serialNumber),
    ),
    materials: offeredMaterials,
    customers,
    cart,
    addLine,
    updateLine,
    removeLine,
    customerId,
    setCustomerId,
    customer,
    isCash,
    cashName,
    setCashName,
    cashPhone,
    setCashPhone,
    discountType,
    setDiscountType,
    discountValue,
    setDiscountValue,
    notes,
    setNotes,
    totals,
    rows: effectiveRows,
    setRowMethod,
    setRowAmount,
    splitPayment,
    removeRow,
    payNothingNow,
    received,
    setReceived,
    paid,
    onAccount,
    handedDiff,
    cashChange,
    receivedShort,
    pendingSettlement,
    setPendingSettlement,
    violation,
    saving,
    complete,
    lastSale,
    setLastSale,
    resetSale,
    printReceipt,
  };
}

export type PosSaleState = ReturnType<typeof usePosSale>;
