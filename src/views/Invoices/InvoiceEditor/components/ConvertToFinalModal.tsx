import { useMemo, useState } from 'react';
import { ArrowLeftRight, CheckSquare, Factory, Square } from 'lucide-react';
import { NumberInput } from '../../../../components/ui/Field';
import { Badge } from '../../../../components/ui/Badge';
import { Button } from '../../../../components/ui/Button';
import { Modal } from '../../../../components/ui/Modal';
import type { Invoice } from '../../../../types';
import { apiCalculateInvoice, bulkUpsert } from '../../../../api/client';
import { useAuth } from '../../../../context/AuthContext';
import { useConfirm } from '../../../../context/ConfirmContext';
import { useInvoices } from '../../../../context/InvoicesContext';
import { useSettings } from '../../../../context/SettingsContext';
import { useShippingOrders } from '../../../../context/ShippingOrdersContext';
import { useToast } from '../../../../context/ToastContext';
import { useWorkOrders } from '../../../../context/WorkOrdersContext';
import { logAudit } from '../../../../context/AuditLogContext';
import { partyLinkNotice, withPartyLink } from '../../../../config/partyLinks';
import { formatCurrency } from '../../../../utils/formatters';
import { filterAvailableEstimatesOrProducts } from '../utils/invoiceEditorMath';
import {
  buildConversionLines,
  linkedUnits,
  defaultDecisions,
  planConversion,
  type ConversionPlan,
  type ConversionProduct,
  type LineDecision,
} from '../utils/proformaConversion';
import { isBatchLine, markedSold } from '../../../../config/productionBatch';
import { IssueWorkOrdersModal } from '../../../WorkOrders/IssueWorkOrdersModal';
import { batchLimits } from '../utils/batchInvoiceLines';
import { localDateTimeISO } from '../../../../utils/localDate';
import { findInProduction, inProductionMessage } from '../utils/inProductionCheck';

interface ConvertToFinalModalProps {
  proforma: Invoice;
  onClose: () => void;
  /** Called after the final invoice is saved (the editor closes). */
  onConverted: () => void;
}

const statusLabel = (p: ConversionProduct) => p.mfgStatus || p.status || 'قيد التصنيع';

/** Converts a saved proforma (or its still-open part) into a final invoice. */
export function ConvertToFinalModal({ proforma, onClose, onConverted }: ConvertToFinalModalProps) {
  const { hasPermission, currentUser } = useAuth();
  const toast = useToast();
  const confirm = useConfirm();
  const { invoices, setInvoices } = useInvoices();
  const { workOrders, setWorkOrders } = useWorkOrders();
  const { shippingOrders } = useShippingOrders();
  const { generateIdAsync } = useSettings();
  const [busy, setBusy] = useState(false);
  /** After the invoice is issued: what stays open on the proforma, offered as manufacturing orders. */
  const [remainder, setRemainder] = useState<ConversionPlan['remainder'] | null>(null);

  const limits = useMemo(() => batchLimits(workOrders, invoices), [workOrders, invoices]);
  const readyOf = (p: ConversionProduct) => limits.get(p.serialNumber)?.ready ?? 0;
  const available = useMemo(
    () =>
      filterAvailableEstimatesOrProducts({
        invoiceType: 'نهائية',
        items: [],
        estimates: [],
        workOrders,
        invoices,
        shippingOrders,
      }) as ConversionProduct[],
    [workOrders, invoices, shippingOrders],
  );
  const lines = useMemo(() => buildConversionLines(proforma, available), [proforma, available]);
  const [decisions, setDecisions] = useState<Record<number, LineDecision>>(() => defaultDecisions(lines));
  const plan = useMemo(() => planConversion(proforma, lines, decisions), [proforma, lines, decisions]);
  const planTotal = plan.finalItems.reduce(
    (s, it) => s + (Number(it.sellPrice) || 0) * (Number(it.requestedQty) || 1),
    0,
  );

  const takenElsewhere = (index: number) =>
    new Set(Object.entries(decisions).flatMap(([k, d]) => (Number(k) === index ? [] : d.linkedSerials)));
  /** Pieces of a batch taken by the other lines of this proforma. */
  const batchTakenElsewhere = (index: number, sn: string) =>
    Object.entries(decisions).reduce((s, [k, d]) => (Number(k) === index ? s : s + (d.batchQty?.[sn] ?? 0)), 0);
  const setBatchQty = (index: number, sn: string, qty: number) =>
    setDecisions((prev) => {
      const d = prev[index] ?? { linkedSerials: [], rest: 'keep' };
      const others = d.linkedSerials.filter((x) => x !== sn);
      return {
        ...prev,
        [index]: { ...d, linkedSerials: qty > 0 ? [...others, sn] : others, batchQty: { ...d.batchQty, [sn]: qty } },
      };
    });

  const toggleSerial = (index: number, sn: string, max: number) =>
    setDecisions((prev) => {
      const d = prev[index] ?? { linkedSerials: [], rest: 'keep' };
      const has = d.linkedSerials.includes(sn);
      const line = lines.find((l) => l.index === index);
      if (!has && line && linkedUnits(line, d) >= max) return prev;
      return {
        ...prev,
        [index]: { ...d, linkedSerials: has ? d.linkedSerials.filter((x) => x !== sn) : [...d.linkedSerials, sn] },
      };
    });
  const setRest = (index: number, rest: LineDecision['rest']) =>
    setDecisions((prev) => ({ ...prev, [index]: { ...(prev[index] ?? { linkedSerials: [] }), rest } }));

  const handleConvert = async () => {
    if (busy) return;
    if (!hasPermission('invoices', 'create')) {
      toast.error('ليس لديك صلاحية لإصدار فواتير نهائية.');
      return;
    }
    if (plan.finalItems.length === 0) {
      toast.warning('لا توجد بنود للتحويل: اربط منتجات أو اختر «بيع بدون رقم تسلسلي» لبند واحد على الأقل.');
      return;
    }
    const notReady = findInProduction(plan.linkedSerials, workOrders, {
      lines: plan.finalItems,
      limits: batchLimits(workOrders, invoices),
    });
    if (
      notReady.length > 0 &&
      !(await confirm({
        title: 'منتجات لم تجهز بعد',
        message: inProductionMessage(notReady),
        confirmLabel: 'إصدار الفاتورة النهائية',
        cancelLabel: 'مراجعة الربط',
        variant: 'primary',
      }))
    )
      return;
    setBusy(true);
    try {
      // Percent discounts carry over; a fixed discount is shared pro rata with the converted part.
      const proformaSubtotal = (proforma.items || []).reduce(
        (s, it) => s + (Number(it.sellPrice) || 0) * (Number(it.requestedQty) || 1),
        0,
      );
      const isPercent = proforma.discountType === 'percent';
      const fixedShare =
        !isPercent && proformaSubtotal > 0
          ? (Number(proforma.discount) || 0) * Math.min(1, planTotal / proformaSubtotal)
          : 0;
      const discountValue = isPercent
        ? Number(proforma.discountValue ?? proforma.discount) || 0
        : Math.round(fixedShare * 1000) / 1000;
      const calc = await apiCalculateInvoice({
        items: plan.finalItems.map((it) => ({
          sellPrice: Number(it.sellPrice) || 0,
          requestedQty: Number(it.requestedQty) || 1,
          desc: it.desc,
          serialNumber: it.serialNumber,
        })),
        discountType: isPercent ? 'percent' : 'fixed',
        discountValue,
      });
      if (!calc.success || !calc.data) throw new Error(calc.error || 'تعذّر حساب إجمالي الفاتورة النهائية.');

      const finalId = await generateIdAsync('invF', proforma.customerName);
      const finalInvoice: Invoice = {
        id: finalId,
        date: localDateTimeISO(),
        type: 'نهائية',
        customerName: proforma.customerName,
        customerId: proforma.customerId,
        items: plan.finalItems,
        total: calc.data.subtotal,
        discount: calc.data.discount,
        discountType: isPercent ? 'percent' : 'fixed',
        discountValue,
        netTotal: calc.data.netTotal,
        notes: proforma.notes,
        terms: proforma.terms,
        createdBy: currentUser
          ? {
              id: currentUser.id,
              name: currentUser.displayName,
              jobTitle: currentUser.jobTitle || '',
              signature: currentUser.signature || '',
              stamp: currentUser.stamp || '',
            }
          : proforma.createdBy,
        attachments: [],
        sourceProformaId: proforma.id,
      };
      const updatedProforma: Invoice = {
        ...proforma,
        items: plan.proformaItems,
        convertedTo: [...(proforma.convertedTo || []), finalId],
      };
      const res = await bulkUpsert('invoices', [finalInvoice, updatedProforma]);
      if (!res.success) throw new Error(res.error || 'فشل حفظ الفاتورة النهائية.');

      setInvoices((prev) => [
        withPartyLink('customer', finalInvoice, res),
        ...prev.filter((i) => i.id !== finalId && i.id !== proforma.id),
        withPartyLink('customer', updatedProforma, res),
      ]);
      const customerNotice = partyLinkNotice('customer', finalInvoice, res);
      if (customerNotice) toast.success(customerNotice);
      if (plan.linkedSerials.length > 0) {
        const sold = new Set(plan.linkedSerials);
        await setWorkOrders((prev) =>
          prev.map((wo) =>
            wo.items.some((wi) => !isBatchLine(wi) && sold.has(wi.serialNumber))
              ? {
                  ...wo,
                  items: wo.items.map((wi) =>
                    sold.has(wi.serialNumber) ? markedSold(wi) : wi,
                  ),
                }
              : wo,
          ),
        );
      }
      logAudit({
        actionType: 'create',
        entityType: 'فواتير المبيعات',
        entityId: finalId,
        title: `تحويل الفاتورة المبدئية ${proforma.id} إلى نهائية: ${finalId}`,
        details: `العميل: ${proforma.customerName} | البنود: ${plan.finalItems.length} | الصافي: ${formatCurrency(calc.data.netTotal)} د.ل`,
        targetCollection: 'invoices',
        previousState: proforma,
        nextState: finalInvoice,
      });

      toast.success(
        `تم إصدار الفاتورة النهائية ${finalId}${plan.remainder.length > 0 ? '، وبقي جزء مفتوح في الفاتورة المبدئية' : ''}.`,
      );
      if (plan.remainder.length > 0 && hasPermission('workOrders', 'create')) setRemainder(plan.remainder);
      else onConverted();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذّر التحويل.');
    } finally {
      setBusy(false);
    }
  };

  const close = () => {
    if (!busy) onClose();
  };

  if (remainder) {
    return (
      <IssueWorkOrdersModal
        products={remainder.map(({ item: { notes: _notes, ...item }, qty }) => ({ item, qty: Math.ceil(qty) }))}
        source={`من الفاتورة المبدئية ${proforma.id}`}
        customerName={proforma.customerName}
        notes={`من الفاتورة المبدئية ${proforma.id}`}
        proformaId={proforma.id}
        intro="صدرت الفاتورة النهائية، وبقيت هذه الكميات مفتوحة في الفاتورة المبدئية. هل تصدر لها أوامر تصنيع الآن؟ عند جهوزها حوّل البقية إلى نهائية من نفس الفاتورة المبدئية."
        cancelLabel="لاحقاً"
        onClose={onConverted}
        onIssued={onConverted}
      />
    );
  }

  return (
    <Modal
      isOpen
      onClose={close}
      size="lg"
      closeOnBackdrop={false}
      title={
        <span className="flex items-center gap-2 min-w-0">
          <ArrowLeftRight className="w-5 h-5 text-brand-primary shrink-0" aria-hidden="true" />
          <span className="truncate">
            تحويل <bdi>{proforma.id}</bdi> إلى فاتورة نهائية
          </span>
        </span>
      }
      footer={
        <div className="flex flex-wrap items-center gap-3 justify-between w-full">
          <div className="text-xs text-ink-muted">
            الفاتورة النهائية: <b className="text-base text-ink tabular-nums">{plan.finalItems.length}</b> بند ·{' '}
            <b className="tabular-nums text-ink whitespace-nowrap">{formatCurrency(planTotal)}</b> قبل الخصم
            {plan.remainder.length > 0 && (
              <span className="block mt-1 text-warning-ink font-semibold">
                <Factory className="w-3.5 h-3.5 inline me-1" aria-hidden="true" />
                يبقى جزء مفتوح وسيُسأل عن أوامر التصنيع
              </span>
            )}
          </div>
          <div className="flex gap-2">
            <Button variant="secondary" disabled={busy} onClick={close}>
              إلغاء
            </Button>
            <Button
              icon={ArrowLeftRight}
              loading={busy}
              disabled={plan.finalItems.length === 0}
              onClick={() => void handleConvert()}
            >
              إصدار الفاتورة النهائية
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-3 text-sm">
        {lines.length === 0 && <p className="text-center text-ink-muted py-6">كل بنود هذه الفاتورة حُوّلت مسبقاً.</p>}
        {lines.map((line) => {
          const d = decisions[line.index] ?? { linkedSerials: [], rest: 'keep' as const };
          const max = Math.floor(line.openQty);
          const linked = linkedUnits(line, d);
          const rest = Math.max(0, line.openQty - linked);
          const elsewhere = takenElsewhere(line.index);
          return (
            <div key={line.index} className="rounded-control border border-border-subtle p-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div className="font-semibold text-ink">
                  {line.item.desc}
                  {!line.isEstimate && (
                    <Badge tone="neutral" className="ms-2">
                      {line.item.isMaterial ? 'مادة' : 'بند'} · ينتقل كما هو
                    </Badge>
                  )}
                </div>
                <div className="text-xs text-ink-muted">
                  الكمية المفتوحة: <b className="text-ink tabular-nums">{line.openQty}</b> {line.item.unit || ''} ·{' '}
                  <span className="tabular-nums whitespace-nowrap">
                    {formatCurrency(Number(line.item.sellPrice) || 0)}
                  </span>{' '}
                  للوحدة
                </div>
              </div>

              {line.isEstimate && (
                <>
                  {line.candidates.length > 0 ? (
                    <div className="mt-2.5">
                      <div className="text-xs font-medium text-ink-muted mb-1.5">
                        ربط بمنتجات من نفس التقدير (غير مباعة وغير منقولة):{' '}
                        <span className="tabular-nums text-ink">
                          {linked} من {max}
                        </span>
                      </div>
                      <ul className="grid sm:grid-cols-2 gap-1.5">
                        {line.candidates.map((p) => {
                          if (isBatchLine(p)) {
                            const free = Math.max(0, (p.availableQty ?? 0) - batchTakenElsewhere(line.index, p.serialNumber));
                            const qty = d.linkedSerials.includes(p.serialNumber) ? (d.batchQty?.[p.serialNumber] ?? 0) : 0;
                            const most = Math.min(free, max - linked + qty);
                            return (
                              <li
                                key={p.serialNumber}
                                className={`flex flex-wrap items-center gap-2 rounded-control border px-2.5 py-1.5 ${
                                  qty > 0 ? 'border-brand-primary bg-brand-soft' : 'border-border-subtle'
                                }`}
                              >
                                <span className="text-xs">
                                  <span dir="ltr" className="font-semibold text-ink tabular-nums">
                                    {p.serialNumber}
                                  </span>
                                  <span className="block text-ink-muted">
                                    دفعة: المتبقي {free}، الجاهز {readyOf(p)}
                                  </span>
                                </span>
                                <NumberInput
                                  aria-label={`الكمية من الدفعة ${p.serialNumber}`}
                                  className="ms-auto w-20 text-center"
                                  min={0}
                                  max={most}
                                  step={1}
                                  value={qty}
                                  onChange={(e) =>
                                    setBatchQty(
                                      line.index,
                                      p.serialNumber,
                                      Math.min(most, Math.max(0, Math.floor(Number(e.target.value) || 0))),
                                    )
                                  }
                                />
                              </li>
                            );
                          }
                          const checked = d.linkedSerials.includes(p.serialNumber);
                          const blocked = elsewhere.has(p.serialNumber) || (!checked && linked >= max);
                          const ready = statusLabel(p) === 'جاهز';
                          return (
                            <li key={p.serialNumber}>
                              <button
                                type="button"
                                aria-pressed={checked}
                                disabled={blocked}
                                onClick={() => toggleSerial(line.index, p.serialNumber, max)}
                                className={`w-full min-h-10 flex items-center gap-2 rounded-control border px-2.5 py-1.5 text-start transition-colors focus-visible:outline-2 focus-visible:outline-brand-primary disabled:opacity-40 disabled:cursor-not-allowed ${
                                  checked
                                    ? 'border-brand-primary bg-brand-soft'
                                    : 'border-border-subtle hover:bg-surface-muted'
                                }`}
                              >
                                {checked ? (
                                  <CheckSquare className="w-4 h-4 text-brand-primary shrink-0" aria-hidden="true" />
                                ) : (
                                  <Square className="w-4 h-4 text-ink-muted shrink-0" aria-hidden="true" />
                                )}
                                <span dir="ltr" className="text-xs font-semibold text-ink tabular-nums">
                                  {p.serialNumber}
                                </span>
                                <Badge tone={ready ? 'success' : 'warning'} className="ms-auto">
                                  {statusLabel(p)}
                                </Badge>
                              </button>
                            </li>
                          );
                        })}
                      </ul>
                    </div>
                  ) : (
                    <p className="mt-2 text-xs text-ink-muted">
                      لا توجد منتجات مصنّعة أو قيد التصنيع من هذا التقدير متاحة للربط.
                    </p>
                  )}
                  {rest > 0 && (
                    <fieldset className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
                      <legend className="text-xs font-medium text-ink-muted mb-1">
                        الباقي (<span className="tabular-nums">{rest}</span> {line.item.unit || 'وحدة'}):
                      </legend>
                      <label className="inline-flex items-center gap-1.5 text-ink min-h-8 cursor-pointer">
                        <input
                          type="radio"
                          className="accent-brand-primary w-4 h-4"
                          name={`rest-${line.index}`}
                          checked={d.rest === 'keep'}
                          onChange={() => setRest(line.index, 'keep')}
                        />
                        يبقى مفتوحاً في المبدئية
                      </label>
                      <label className="inline-flex items-center gap-1.5 text-ink min-h-8 cursor-pointer">
                        <input
                          type="radio"
                          className="accent-brand-primary w-4 h-4"
                          name={`rest-${line.index}`}
                          checked={d.rest === 'sell'}
                          onChange={() => setRest(line.index, 'sell')}
                        />
                        بيع بدون رقم تسلسلي
                      </label>
                    </fieldset>
                  )}
                </>
              )}
            </div>
          );
        })}
      </div>
    </Modal>
  );
}
