import React, { useMemo, useState } from 'react';
import { CheckCircle2, ClipboardList, Plus, Printer, Save, Trash2, Wallet } from 'lucide-react';
import { Modal } from '../../../components/ui/Modal';
import { Button, IconButton } from '../../../components/ui/Button';
import { Field, Input, NumberInput, Select, Textarea } from '../../../components/ui/Field';
import { Badge } from '../../../components/ui/Badge';
import { CustomerSelect } from '../../../components/ui/CustomerSelect';
import { SubTabNav } from '../../../components/ui/SubTabNav';
import { UnitSelect } from '../../../components/ui/UnitSelect';
import { useAuth } from '../../../context/AuthContext';
import { useToast } from '../../../context/ToastContext';
import { useConfirm } from '../../../context/ConfirmContext';
import { usePrint } from '../../../context/PrintContext';
import { useCustomers } from '../../../context/CustomersContext';
import { formatCurrency } from '../../../utils/formatters';
import { localDateISO } from '../../../utils/localDate';
import { PAYMENT_METHODS, PAYMENT_METHOD_LABELS_AR, type PaymentMethod } from '../../../config/payments';
import {
  computeOpenOrderTotals,
  DEFAULT_LINE_UNIT,
  DEFAULT_MARKUP_PERCENT,
  OPEN_ORDER_LINE_KINDS,
  OPEN_ORDER_LINE_KIND_LABELS,
  lineCost,
  lineSuggestions,
  openOrderDatesProblem,
  openOrderPrintContent,
  round3,
  withMaterialSuggestions,
  type LineSuggestion,
  type OpenOrderLine,
  type OpenOrderPresentation,
} from '../../../config/openWorkOrder';
import {
  addOpenWorkOrderPayment,
  closeOpenWorkOrder,
  createOpenWorkOrder,
  deleteOpenWorkOrder,
  updateOpenWorkOrder,
  type OpenWorkOrder,
  type OpenWorkOrderInput,
} from '../../../api/openWorkOrdersApi';
import { productionInvoicesOf } from '../../../config/productionInvoice';
import { useInvoices } from '../../../context/InvoicesContext';
import { useInventory } from '../../../context/InventoryContext';
import { useCostMaterials } from '../../../hooks/useCostMaterials';
import { normalizeMaterialId } from '../../../config/compositeMaterials';
import { activeMaterials, altUnitFactor, materialUnits, priceInUnit, sameUnit } from '../../../config/materialDetails';
import { formatQty } from '../../../config/inventory';
import { OverStockNotice } from '../../Inventory/OverStockNotice';
import { WarehouseField } from '../../Inventory/WarehouseField';
import { LineDescriptionInput } from './LineDescriptionInput';
import { PrintOptionsModal } from './PrintOptionsModal';
import { ProductionInvoicesSection } from './ProductionInvoicesSection';
import type { OpenWorkOrderPrintData } from '../../../components/print/templates/OpenWorkOrderPrintTemplate';

export interface OpenWorkOrderEditorProps {
  /** Null for a new order. */
  order: OpenWorkOrder | null;
  /** The company's orders: their line descriptions are suggested while typing. */
  orders: OpenWorkOrder[];
  onClose: () => void;
  /** Called with the saved order (or null after a delete) so the list refreshes. */
  onChanged: (order: OpenWorkOrder | null) => void;
}

const newLineId = () => `L${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`;

const blankLine = (): OpenOrderLine => ({ id: newLineId(), date: localDateISO(), kind: 'materials', desc: '', qty: 1, unit: DEFAULT_LINE_UNIT, unitCost: 0 });

/** The lines that come out of stock, as the over-stock notice reads them. */
const stockLines = (lines: ReadonlyArray<OpenOrderLine>) => lines.filter((l) => l.materialId).map((l) => ({ ...l, isMaterial: true }));

function toInput(order: OpenWorkOrder | null): OpenWorkOrderInput {
  return {
    title: order?.title ?? '',
    customerId: order?.customerId ?? '',
    site: order?.site ?? '',
    // A saved order without a start date keeps it empty: today's date could fall after its delivery.
    startDate: order ? (order.startDate ?? '') : localDateISO(),
    deliveryDate: order?.deliveryDate ?? '',
    notes: order?.notes ?? '',
    markupPercent: order?.markupPercent ?? DEFAULT_MARKUP_PERCENT,
    budget: order?.budget ?? null,
    warehouseId: order?.warehouseId ?? null,
    lines: order?.lines?.length ? order.lines : [blankLine()],
  };
}

/** Lines left out of each order's last print: the preview replaces the page, and coming back keeps the choice. */
const lastExcluded = new Map<string, ReadonlySet<string>>();

/** Drops empty rows (no description and no cost) before saving. */
const meaningfulLines = (lines: OpenOrderLine[]) => lines.filter((l) => l.desc.trim() || lineCost(l) !== 0);

const SummaryTile: React.FC<{ label: string; value: number; tone?: 'brand' | 'danger' | 'success' }> = ({ label, value, tone }) => (
  <div className="rounded-card border border-border-subtle bg-surface-card px-3 py-2">
    <div className="text-xs text-ink-muted">{label}</div>
    <div
      className={`font-bold font-mono dir-ltr text-right ${
        tone === 'brand' ? 'text-brand-primary' : tone === 'danger' ? 'text-danger-ink' : tone === 'success' ? 'text-success-ink' : 'text-ink'
      }`}
    >
      {formatCurrency(value)}
    </div>
  </div>
);

export const OpenWorkOrderEditor: React.FC<OpenWorkOrderEditorProps> = ({ order: initial, orders, onClose, onChanged }) => {
  const { hasPermission } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const { setPrintData } = usePrint();
  const { customers } = useCustomers();
  const { invoices } = useInvoices();

  const [order, setOrder] = useState<OpenWorkOrder | null>(initial);
  const [form, setForm] = useState<OpenWorkOrderInput>(() => toInput(initial));
  const [dirty, setDirty] = useState(initial === null);
  const [busy, setBusy] = useState<'save' | 'pay' | 'close' | 'delete' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [printing, setPrinting] = useState(false);
  const [tab, setTab] = useState<'details' | 'payments'>('details');
  const [pay, setPay] = useState<{ amount: string; method: PaymentMethod; date: string; reference: string }>({
    amount: '',
    method: 'cash',
    date: localDateISO(),
    reference: '',
  });

  const closed = order?.status === 'closed';
  const productionInvoices = useMemo(() => (order ? productionInvoicesOf(order.id, invoices) : []), [order, invoices]);
  const canEdit = !closed && (order ? hasPermission('workOrders', 'edit') : hasPermission('workOrders', 'create'));
  const canPay = !closed && !!order && hasPermission('workOrders', 'edit') && hasPermission('payments', 'create');
  const canClose = !closed && !!order && hasPermission('workOrders', 'edit') && hasPermission('invoices', 'create');
  const canDelete = !closed && !!order && hasPermission('workOrders', 'delete') && order.payments.length === 0 && productionInvoices.length === 0;
  const canPrint = hasPermission('workOrders', 'print');

  const recordPaymentLabel = order?.payments.length ? 'تسجيل دفعة' : 'تسجيل العربون';

  const paid = order?.totals.paid ?? 0;
  const totals = useMemo(() => computeOpenOrderTotals(form.lines, form.markupPercent, paid), [form.lines, form.markupPercent, paid]);

  /** Budget against the total spent, before the percentage. */
  const budgetLeft = form.budget === null ? null : round3(form.budget - totals.spent);
  const datesProblem = openOrderDatesProblem(form.startDate, form.deliveryDate);
  const { enabled: stockOn, availableOf, severalWarehouses, state: stock } = useInventory();
  const materials = useCostMaterials();
  const suggestions = useMemo(
    () => (stockOn ? withMaterialSuggestions(activeMaterials(materials), lineSuggestions(orders)) : lineSuggestions(orders)),
    [orders, stockOn, materials]
  );
  const materialOf = (line: OpenOrderLine) =>
    line.materialId ? materials.find((m) => normalizeMaterialId(m.id) === line.materialId) : undefined;

  const patch = (p: Partial<OpenWorkOrderInput>) => {
    setForm((f) => ({ ...f, ...p }));
    setDirty(true);
  };
  const patchLine = (id: string, p: Partial<OpenOrderLine>) =>
    patch({ lines: form.lines.map((l) => (l.id === id ? { ...l, ...p } : l)) });

  /** The kind and unit come along. An earlier line's cost does not, because prices change; a material's is today's. */
  const pickSuggestion = (line: OpenOrderLine, { cost, ...s }: LineSuggestion) =>
    patchLine(line.id, { ...s, materialId: s.materialId, ...(s.materialId && !(line.unitCost > 0) ? { unitCost: cost ?? 0 } : {}) });

  /** Under a line taken from stock: what is left of it, and how to keep it out. */
  const stockNote = (line: OpenOrderLine, i: number) => {
    const material = stockOn ? materialOf(line) : undefined;
    if (!material) return null;
    const available = availableOf(material.id, severalWarehouses ? form.warehouseId || stock?.warehouses.find((w) => w.isDefault)?.id : null);
    return (
      <div className="flex flex-wrap items-center gap-x-3 px-1 pt-1 text-xs">
        <span className="text-success-ink font-bold">
          {available === null ? 'مادة غير متابَعة في المخزون' : 'تُخصم من المخزون'}
        </span>
        {available !== null && (
          <span className={available < 0 ? 'text-danger-ink' : 'text-ink-muted'}>
            الرصيد الآن <bdi className="tabular-nums">{formatQty(available)}</bdi> {material.unit}
          </span>
        )}
        {canEdit && (
          <button
            type="button"
            className="min-h-7 font-bold text-brand-ink hover:underline rounded-control focus-visible:outline-2 focus-visible:outline-brand-primary"
            aria-label={`لا تخصم البند ${i + 1} من المخزون`}
            onClick={() => patchLine(line.id, { materialId: undefined })}
          >
            لا تخصمه
          </button>
        )}
      </div>
    );
  };

  const validate = (): string | null => {
    if (!form.title.trim()) return 'يرجى إدخال وصف العمل.';
    if (!form.customerId) return 'يرجى اختيار العميل.';
    if (datesProblem) return datesProblem;
    if (!(form.markupPercent >= 0)) return 'نسبة الزيادة والمكسب لا تكون سالبة.';
    return null;
  };

  /** Saves when needed; returns the stored order or null on failure. */
  const save = async (): Promise<OpenWorkOrder | null> => {
    if (!dirty && order) return order;
    const problem = validate();
    if (problem) {
      setError(problem);
      setTab('details');
      return null;
    }
    // A customer picked by name (CustomerSelect may hand back a name) is resolved to its id.
    const customer = customers.find((c) => c.id === form.customerId || c.name === form.customerId);
    const body = { ...form, customerId: customer?.id ?? form.customerId, lines: meaningfulLines(form.lines) };
    setBusy('save');
    setError(null);
    const res = order ? await updateOpenWorkOrder(order.id, body) : await createOpenWorkOrder(body);
    setBusy(null);
    if (!res.success || !res.data) {
      setError(res.error || 'تعذر حفظ الأمر.');
      return null;
    }
    setOrder(res.data);
    setForm(toInput(res.data));
    setDirty(false);
    onChanged(res.data);
    return res.data;
  };

  const handleSave = async () => {
    const saved = await save();
    if (saved) toast.success(`تم حفظ أمر العمل ${saved.id}`);
  };

  const handlePay = async () => {
    if (!order) return;
    const amount = Number(pay.amount);
    if (!(amount > 0)) {
      setError('أدخل مبلغ الدفعة.');
      return;
    }
    setBusy('pay');
    setError(null);
    const res = await addOpenWorkOrderPayment(order.id, {
      amount,
      method: pay.method,
      date: pay.date,
      reference: pay.reference.trim() || undefined,
    });
    setBusy(null);
    if (!res.success || !res.data) {
      setError(res.error || 'تعذر تسجيل الدفعة.');
      return;
    }
    // Keep unsaved line edits: only the receipts and paid total come from the server.
    setOrder(res.data.order);
    onChanged(res.data.order);
    setPay((p) => ({ ...p, amount: '', reference: '' }));
    toast.success('تم تسجيل الدفعة على أمر العمل');
  };

  /** An amount typed on the payments tab but never recorded would be lost. False brings the user back to it. */
  const leavePendingPayment = async (confirmLabel: string): Promise<boolean> => {
    if (!canPay || !(Number(pay.amount) > 0)) return true;
    const ok = await confirm({
      title: 'دفعة لم تُسجَّل',
      message: `كتبت دفعة بمبلغ ${formatCurrency(Number(pay.amount))} ولم تضغط «${recordPaymentLabel}». إذا تابعت فلن تُحسب.`,
      confirmLabel,
      cancelLabel: 'رجوع إلى الدفعة',
    });
    if (ok) setPay((p) => ({ ...p, amount: '' }));
    else setTab('payments');
    return ok;
  };

  /** Saves first (the preview replaces the page), then prints what is stored. */
  const printWith = async (presentation: OpenOrderPresentation, excluded: ReadonlySet<string>) => {
    setPrinting(false);
    const base = canEdit ? await save() : order;
    if (!base) return;
    lastExcluded.set(base.id, excluded);
    const content = openOrderPrintContent(base.lines, base.markupPercent, presentation, excluded);
    const data: OpenWorkOrderPrintData = {
      id: base.id,
      title: base.title,
      customerName: base.customerName,
      site: base.site,
      startDate: base.startDate,
      deliveryDate: base.deliveryDate,
      notes: base.notes,
      status: base.status,
      invoiceId: base.invoiceId,
      presentation,
      lines: content.lines,
      partial: content.partial,
      printedTotal: content.total,
      totals: base.totals,
      payments: base.payments,
    };
    setPrintData({ type: 'OPEN_WORK_ORDER', data });
  };

  const handleClose = async () => {
    if (!(await leavePendingPayment('إغلاق الأمر بدونها'))) return;
    const saved = await save();
    if (!saved) return;
    const ok = await confirm({
      title: 'إغلاق أمر العمل',
      message: `ستصدر فاتورة نهائية بمبلغ ${formatCurrency(saved.totals.due)} للعميل ${saved.customerName}، في سطر واحد باسم «${saved.title}»، وتنتقل إليها الدفعات المسجلة (${formatCurrency(saved.totals.paid)}). لا يمكن تعديل الأمر بعد الإغلاق.`,
      confirmLabel: 'إغلاق وإصدار الفاتورة',
      variant: 'primary',
    });
    if (!ok) return;
    setBusy('close');
    setError(null);
    const res = await closeOpenWorkOrder(saved.id);
    setBusy(null);
    if (!res.success || !res.data) {
      setError(res.error || 'تعذر إغلاق الأمر.');
      return;
    }
    setOrder(res.data.order);
    setForm(toInput(res.data.order));
    onChanged(res.data.order);
    toast.success(`أُغلق الأمر وصدرت الفاتورة النهائية ${res.data.invoiceId}`);
  };

  const handleDelete = async () => {
    if (!order) return;
    const ok = await confirm({ title: 'حذف أمر العمل', message: `سيُحذف أمر العمل ${order.id} وبنوده.`, confirmLabel: 'حذف' });
    if (!ok) return;
    setBusy('delete');
    const res = await deleteOpenWorkOrder(order.id);
    setBusy(null);
    if (!res.success) {
      setError(res.error || 'تعذر حذف الأمر.');
      return;
    }
    onChanged(null);
    toast.success('تم حذف أمر العمل');
    onClose();
  };

  const requestClose = async () => {
    if (!(await leavePendingPayment('إغلاق النافذة بدونها'))) return;
    if (dirty && canEdit) {
      const ok = await confirm({ title: 'تغييرات غير محفوظة', message: 'أغلق النافذة بدون حفظ التغييرات؟', confirmLabel: 'إغلاق بدون حفظ' });
      if (!ok) return;
    }
    onClose();
  };

  const title = order ? (
    <span className="flex flex-wrap items-center gap-2">
      أمر عمل مفتوح <span className="font-mono text-base">{order.id}</span>
      {closed ? <Badge tone="success">مغلق — {order.invoiceId}</Badge> : <Badge tone="brand">مفتوح</Badge>}
    </span>
  ) : (
    'أمر عمل مفتوح جديد'
  );

  return (
    <>
      <Modal
        isOpen
        onClose={requestClose}
        closeOnBackdrop={false}
        size="full"
        title={title}
        description="بنود التكلفة تُضاف أثناء العمل، ونسبة الزيادة والمكسب تُحسب على إجمالي المصروف."
        footer={
          <div className="flex flex-wrap items-center gap-2 w-full">
            {canDelete && (
              <Button variant="ghost" icon={Trash2} onClick={handleDelete} loading={busy === 'delete'}>
                حذف
              </Button>
            )}
            <span className="flex-1" />
            {canPrint && (
              <Button variant="secondary" icon={Printer} onClick={async () => {
                  if (await leavePendingPayment('الطباعة بدونها')) setPrinting(true);
                }}>
                طباعة / PDF
              </Button>
            )}
            {canClose && (
              <Button variant="secondary" icon={CheckCircle2} onClick={() => void handleClose()} loading={busy === 'close'} disabled={busy !== null}>
                إغلاق وإصدار فاتورة نهائية
              </Button>
            )}
            {canEdit && (
              <Button icon={Save} onClick={handleSave} loading={busy === 'save'} disabled={!dirty && !!order}>
                حفظ
              </Button>
            )}
          </div>
        }
      >
        <div className="space-y-5">
          {error && (
            <div role="alert" className="rounded-control bg-danger-soft text-danger-ink px-3 py-2 text-sm">
              {error}
            </div>
          )}

          {order && (
            <SubTabNav
              ariaLabel="أقسام أمر العمل"
              tabs={[
                { id: 'details', label: 'تفاصيل الأمر', icon: ClipboardList },
                { id: 'payments', label: 'العربون والدفعات', icon: Wallet, count: order.payments.length },
              ]}
              activeTab={tab}
              onChange={(id) => setTab(id as typeof tab)}
            />
          )}

          {tab === 'details' && (
            <>
          <fieldset disabled={!canEdit} className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
            <Field label="وصف العمل" required className="md:col-span-2">
              {(ids) => (
                <Input
                  id={ids.id}
                  aria-describedby={ids.describedBy}
                  value={form.title}
                  maxLength={200}
                  placeholder="مثال: ترميم واجهة فيلا"
                  onChange={(e) => patch({ title: e.target.value })}
                />
              )}
            </Field>
            <div className="flex flex-col gap-1.5 md:col-span-2">
              <span className="text-sm font-medium text-ink">
                العميل<span className="text-danger-ink ms-0.5" aria-hidden="true">*</span>
              </span>
              {canEdit && !(order && order.payments.length > 0) ? (
                <CustomerSelect value={form.customerId} onChange={(id) => patch({ customerId: id })} />
              ) : (
                <div className="h-10 flex items-center px-3 rounded-control bg-surface-muted text-ink">
                  {order?.customerName}
                </div>
              )}
            </div>
            <Field label="الموقع" className="md:col-span-2">
              {(ids) => (
                <Input id={ids.id} value={form.site} maxLength={200} onChange={(e) => patch({ site: e.target.value })} />
              )}
            </Field>
            <Field label="تاريخ البدء">
              {(ids) => (
                <Input id={ids.id} type="date" value={form.startDate} onChange={(e) => patch({ startDate: e.target.value })} />
              )}
            </Field>
            <Field label="تاريخ التسليم" error={datesProblem}>
              {(ids) => (
                <Input
                  id={ids.id}
                  aria-describedby={ids.describedBy}
                  invalid={ids.invalid}
                  type="date"
                  min={form.startDate || undefined}
                  value={form.deliveryDate}
                  onChange={(e) => patch({ deliveryDate: e.target.value })}
                />
              )}
            </Field>
            <Field label="نسبة الزيادة والمكسب (%)" hint="تُحسب على إجمالي المصروف">
              {(ids) => (
                <NumberInput
                  id={ids.id}
                  aria-describedby={ids.describedBy}
                  min={0}
                  max={1000}
                  step="0.5"
                  value={form.markupPercent}
                  onChange={(e) => patch({ markupPercent: e.target.value === '' ? 0 : Number(e.target.value) })}
                />
              )}
            </Field>
            <Field label="ميزانية المشروع" hint="للمتابعة الداخلية، لا تظهر في الطباعة">
              {(ids) => (
                <NumberInput
                  id={ids.id}
                  aria-describedby={ids.describedBy}
                  min={0}
                  step="0.001"
                  placeholder="بلا ميزانية"
                  value={form.budget ?? ''}
                  onChange={(e) => patch({ budget: e.target.value === '' ? null : Number(e.target.value) })}
                />
              )}
            </Field>
            <Field label="ملاحظات" className="md:col-span-2">
              {(ids) => (
                <Textarea id={ids.id} rows={2} value={form.notes} maxLength={2000} onChange={(e) => patch({ notes: e.target.value })} />
              )}
            </Field>
          </fieldset>

          <section aria-labelledby="owo-lines-title" className="space-y-2">
            <div className="flex flex-wrap items-end justify-between gap-2">
              <h3 id="owo-lines-title" className="font-bold text-ink">
                بنود التكلفة
              </h3>
              {form.lines.some((l) => l.materialId) && (
                <WarehouseField className="ms-auto w-56" label="تُخصم المواد من" value={form.warehouseId} disabled={!canEdit} onChange={(warehouseId) => patch({ warehouseId })} />
              )}
              {canEdit && (
                <Button size="sm" variant="soft" icon={Plus} onClick={() => patch({ lines: [...form.lines, blankLine()] })}>
                  إضافة بند
                </Button>
              )}
            </div>
            <div className="overflow-x-auto rounded-card border border-border-subtle">
              <table className="w-full text-sm min-w-[1060px]">
                <thead className="bg-surface-muted text-ink-muted">
                  <tr>
                    <th className="p-2 text-right font-medium w-36">التاريخ</th>
                    <th className="p-2 text-right font-medium w-28">النوع</th>
                    <th className="p-2 text-right font-medium min-w-56">البيان</th>
                    <th className="p-2 text-right font-medium w-24">الكمية</th>
                    <th className="p-2 text-right font-medium w-36">الوحدة</th>
                    <th className="p-2 text-right font-medium w-32">تكلفة الوحدة</th>
                    <th className="p-2 text-right font-medium w-32">الإجمالي</th>
                    {canEdit && <th className="p-2 w-10"><span className="sr-only">حذف</span></th>}
                  </tr>
                </thead>
                <tbody>
                  {form.lines.length === 0 && (
                    <tr>
                      <td colSpan={8} className="p-4 text-center text-ink-muted">
                        لا توجد بنود بعد.
                      </td>
                    </tr>
                  )}
                  {form.lines.map((line, i) => (
                    <tr key={line.id} className="border-t border-border-subtle align-top">
                      <td className="p-1.5">
                        <Input
                          type="date"
                          aria-label={`تاريخ البند ${i + 1}`}
                          value={line.date}
                          disabled={!canEdit}
                          onChange={(e) => patchLine(line.id, { date: e.target.value })}
                        />
                      </td>
                      <td className="p-1.5">
                        <Select
                          aria-label={`نوع البند ${i + 1}`}
                          value={line.kind}
                          disabled={!canEdit}
                          // Only materials are taken from stock.
                          onChange={(e) => patchLine(line.id, { kind: e.target.value as OpenOrderLine['kind'], ...(e.target.value === 'materials' ? {} : { materialId: undefined }) })}
                        >
                          {OPEN_ORDER_LINE_KINDS.map((k) => (
                            <option key={k} value={k}>
                              {OPEN_ORDER_LINE_KIND_LABELS[k]}
                            </option>
                          ))}
                        </Select>
                      </td>
                      <td className="p-1.5">
                        <LineDescriptionInput
                          label={`بيان البند ${i + 1}`}
                          value={line.desc}
                          disabled={!canEdit}
                          suggestions={suggestions}
                          onChange={(desc) => patchLine(line.id, { desc })}
                          onPick={(s) => pickSuggestion(line, s)}
                        />
                        {stockNote(line, i)}
                      </td>
                      <td className="p-1.5">
                        <NumberInput
                          min={0}
                          aria-label={`كمية البند ${i + 1}`}
                          value={line.qty}
                          disabled={!canEdit}
                          onChange={(e) => patchLine(line.id, { qty: e.target.value === '' ? 0 : Number(e.target.value) })}
                        />
                      </td>
                      <td className="p-1.5">
                        {canEdit && materialOf(line) ? (
                          <Select
                            aria-label={`وحدة البند ${i + 1}`}
                            value={materialUnits(materialOf(line)!).find((u) => sameUnit(u, line.unit)) ?? line.unit}
                            onChange={(e) => {
                              const material = materialOf(line)!;
                              patchLine(line.id, { unit: e.target.value, unitCost: priceInUnit(line.unitCost, line.unit, e.target.value, material, [material.defaultPrice]) });
                            }}
                          >
                            {!materialUnits(materialOf(line)!).some((u) => sameUnit(u, line.unit)) && <option value={line.unit}>{line.unit}</option>}
                            {materialUnits(materialOf(line)!).map((u) => (
                              <option key={u} value={u}>
                                {u}
                                {altUnitFactor(u, materialOf(line)!) === 1 ? '' : ` (${altUnitFactor(u, materialOf(line)!)} ${materialOf(line)!.unit})`}
                              </option>
                            ))}
                          </Select>
                        ) : canEdit ? (
                          <UnitSelect
                            className="flex-col"
                            label={`وحدة البند ${i + 1}`}
                            unit={line.unit}
                            onChange={({ unit }) => patchLine(line.id, { unit })}
                          />
                        ) : (
                          <div className="h-10 flex items-center px-3 text-ink">{line.unit}</div>
                        )}
                      </td>
                      <td className="p-1.5">
                        <NumberInput
                          step="0.001"
                          aria-label={`تكلفة وحدة البند ${i + 1}`}
                          value={line.unitCost}
                          disabled={!canEdit}
                          onChange={(e) => patchLine(line.id, { unitCost: e.target.value === '' ? 0 : Number(e.target.value) })}
                        />
                      </td>
                      <td className="p-1.5 pt-4 font-mono dir-ltr text-right">{formatCurrency(lineCost(line))}</td>
                      {canEdit && (
                        <td className="p-1.5">
                          <IconButton
                            icon={Trash2}
                            variant="ghost"
                            size="sm"
                            label={`حذف البند ${i + 1}`}
                            onClick={() => patch({ lines: form.lines.filter((l) => l.id !== line.id) })}
                          />
                        </td>
                      )}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-ink-muted">
              {OPEN_ORDER_LINE_KINDS.filter((k) => totals.byKind[k] !== 0).map((k) => (
                <span key={k}>
                  {OPEN_ORDER_LINE_KIND_LABELS[k]}: <bdi className="font-mono">{formatCurrency(totals.byKind[k])}</bdi>
                </span>
              ))}
            </div>
            {canEdit && (
              <OverStockNotice
                lines={stockLines(form.lines)}
                saved={(order?.warehouseId ?? null) === form.warehouseId ? stockLines(order?.lines ?? []) : undefined}
                warehouseId={form.warehouseId}
              />
            )}
          </section>

            </>
          )}

          <section aria-label="ملخص الأمر" className={`grid grid-cols-2 gap-3 ${budgetLeft === null ? 'md:grid-cols-5' : 'md:grid-cols-3 lg:grid-cols-6'}`}>
            <SummaryTile label="إجمالي المصروف" value={totals.spent} />
            <SummaryTile label={`نسبة الزيادة والمكسب (${totals.markupPercent}%)`} value={totals.markup} />
            <SummaryTile label="المستحق" value={totals.due} tone="brand" />
            <SummaryTile label="المدفوع" value={totals.paid} tone="success" />
            <SummaryTile label="المتبقي" value={totals.remaining} tone={totals.remaining < 0 ? 'danger' : undefined} />
            {budgetLeft !== null && (
              <SummaryTile
                label={budgetLeft < 0 ? 'تجاوز الميزانية' : 'المتبقي من الميزانية'}
                value={Math.abs(budgetLeft)}
                tone={budgetLeft < 0 ? 'danger' : undefined}
              />
            )}
          </section>

          {tab === 'details' && order && hasPermission('invoices', 'view') && (
            <ProductionInvoicesSection
              order={order}
              lines={form.lines}
              labour={totals.byKind.labour}
              invoices={productionInvoices}
              beforePrint={async () => (await leavePendingPayment('الطباعة بدونها')) && (!canEdit || (await save()) !== null)}
            />
          )}

          {tab === 'payments' && order && (
            <section aria-labelledby="owo-pay-title" className="space-y-3">
              <h3 id="owo-pay-title" className="font-bold text-ink">
                العربون والدفعات
              </h3>
              {order.payments.length === 0 ? (
                <p className="text-sm text-ink-muted">لم تُسجل دفعات بعد.</p>
              ) : (
                <ul className="divide-y divide-border-subtle rounded-card border border-border-subtle">
                  {order.payments.map((p, i) => (
                    <li key={p.id} className="flex flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2 text-sm">
                      <span className="font-semibold text-ink">{i === 0 ? 'عربون' : `دفعة ${i + 1}`}</span>
                      <span className="font-mono text-xs text-ink-muted">{p.id}</span>
                      <span className="text-ink-muted">{p.date}</span>
                      <span className="text-ink-muted">{PAYMENT_METHOD_LABELS_AR[p.method]}</span>
                      <bdi className="font-mono font-bold ms-auto">{formatCurrency(p.amount)}</bdi>
                    </li>
                  ))}
                </ul>
              )}
              {canPay && (
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-end rounded-card bg-surface-muted p-3">
                  <Field label="المبلغ">
                    {(ids) => (
                      <NumberInput
                        id={ids.id}
                        min={0}
                        step="0.001"
                        value={pay.amount}
                        onChange={(e) => setPay((p) => ({ ...p, amount: e.target.value }))}
                      />
                    )}
                  </Field>
                  <Field label="طريقة الدفع">
                    {(ids) => (
                      <Select id={ids.id} value={pay.method} onChange={(e) => setPay((p) => ({ ...p, method: e.target.value as PaymentMethod }))}>
                        {PAYMENT_METHODS.map((m) => (
                          <option key={m} value={m}>
                            {PAYMENT_METHOD_LABELS_AR[m]}
                          </option>
                        ))}
                      </Select>
                    )}
                  </Field>
                  <Field label="التاريخ">
                    {(ids) => (
                      <Input id={ids.id} type="date" value={pay.date} onChange={(e) => setPay((p) => ({ ...p, date: e.target.value }))} />
                    )}
                  </Field>
                  <Field label="المرجع">
                    {(ids) => (
                      <Input
                        id={ids.id}
                        value={pay.reference}
                        maxLength={120}
                        placeholder="رقم الصك أو الحوالة"
                        onChange={(e) => setPay((p) => ({ ...p, reference: e.target.value }))}
                      />
                    )}
                  </Field>
                  <Button icon={Wallet} onClick={handlePay} loading={busy === 'pay'}>
                    {recordPaymentLabel}
                  </Button>
                </div>
              )}
            </section>
          )}
        </div>
      </Modal>

      {printing && (
        <PrintOptionsModal
          lines={form.lines}
          markupPercent={form.markupPercent}
          initialExcluded={(order && lastExcluded.get(order.id)) ?? new Set()}
          onClose={() => setPrinting(false)}
          onConfirm={(presentation, excluded) => void printWith(presentation, excluded)}
        />
      )}
    </>
  );
};
