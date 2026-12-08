import { useEffect, useMemo, useState } from 'react';
import { ArrowLeftRight, CheckSquare, Factory, Loader2, Square, X } from 'lucide-react';
import type { Invoice, WorkOrder } from '../../../../types';
import { apiCalculateInvoice, bulkUpsert } from '../../../../api/client';
import { useAuth } from '../../../../context/AuthContext';
import { useConfirm } from '../../../../context/ConfirmContext';
import { useInvoices } from '../../../../context/InvoicesContext';
import { useSettings } from '../../../../context/SettingsContext';
import { useShippingOrders } from '../../../../context/ShippingOrdersContext';
import { useToast } from '../../../../context/ToastContext';
import { useWorkOrders } from '../../../../context/WorkOrdersContext';
import { logAudit } from '../../../../context/AuditLogContext';
import { formatCurrency } from '../../../../utils/formatters';
import { filterAvailableEstimatesOrProducts } from '../utils/invoiceEditorMath';
import {
  buildConversionLines,
  defaultDecisions,
  planConversion,
  type ConversionProduct,
  type LineDecision,
} from '../utils/proformaConversion';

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

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && !busy && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose, busy]);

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
    [workOrders, invoices, shippingOrders]
  );
  const lines = useMemo(() => buildConversionLines(proforma, available), [proforma, available]);
  const [decisions, setDecisions] = useState<Record<number, LineDecision>>(() => defaultDecisions(lines));
  const plan = useMemo(() => planConversion(proforma, lines, decisions), [proforma, lines, decisions]);
  const planTotal = plan.finalItems.reduce((s, it) => s + (Number(it.sellPrice) || 0) * (Number(it.requestedQty) || 1), 0);

  const takenElsewhere = (index: number) =>
    new Set(Object.entries(decisions).flatMap(([k, d]) => (Number(k) === index ? [] : d.linkedSerials)));

  const toggleSerial = (index: number, sn: string, max: number) =>
    setDecisions((prev) => {
      const d = prev[index] ?? { linkedSerials: [], rest: 'keep' };
      const has = d.linkedSerials.includes(sn);
      if (!has && d.linkedSerials.length >= max) return prev;
      return { ...prev, [index]: { ...d, linkedSerials: has ? d.linkedSerials.filter((x) => x !== sn) : [...d.linkedSerials, sn] } };
    });
  const setRest = (index: number, rest: LineDecision['rest']) =>
    setDecisions((prev) => ({ ...prev, [index]: { ...(prev[index] ?? { linkedSerials: [] }), rest } }));

  const createRemainderWorkOrders = async () => {
    if (plan.remainder.length === 0) return 0;
    const units = plan.remainder.reduce((s, r) => s + Math.ceil(r.qty), 0);
    const ok = await confirm({
      title: 'إنشاء أوامر تصنيع للبقية؟',
      message: `بقي ${units} وحدة مفتوحة في الفاتورة المبدئية (${plan.remainder
        .map((r) => `${r.item.desc} × ${r.qty}`)
        .join('، ')}). هل تريد إنشاء أوامر تصنيع لها الآن؟ عند جهوزها يمكنك تحويل البقية إلى نهائية من نفس الفاتورة المبدئية.`,
      confirmLabel: 'إنشاء أوامر التصنيع',
      cancelLabel: 'لاحقاً',
      variant: 'primary',
    });
    if (!ok) return 0;
    if (!hasPermission('workOrders', 'create')) {
      toast.error('ليس لديك صلاحية لإنشاء أوامر تصنيع.');
      return 0;
    }
    const nowIso = new Date().toISOString();
    const created: WorkOrder[] = [];
    for (const { item, qty } of plan.remainder) {
      for (let i = 0; i < Math.ceil(qty); i++) {
        const id = await generateIdAsync('wo');
        const serialNumber = await generateIdAsync('sn');
        const { convertedQty: _c, requestedQty: _q, notes: _n, ...rest } = item;
        created.push({
          id,
          date: nowIso,
          customerName: proforma.customerName,
          notes: `من الفاتورة المبدئية ${proforma.id}`,
          items: [
            {
              ...(rest as unknown as WorkOrder['items'][number]),
              estimateId: String(item.id ?? ''),
              serialNumber,
              status: 'قيد التصنيع',
              customerName: proforma.customerName,
            },
          ],
        });
      }
    }
    await setWorkOrders((prev) => [...created, ...prev]);
    created.forEach((wo) =>
      logAudit({
        actionType: 'create',
        entityType: 'أوامر التصنيع',
        entityId: wo.id,
        title: `إنشاء أمر تصنيع: ${wo.id} من الفاتورة المبدئية ${proforma.id}`,
        details: `المنتج: ${wo.items[0]?.desc} (${wo.items[0]?.serialNumber})`,
        targetCollection: 'work_orders',
        nextState: wo,
      })
    );
    return created.length;
  };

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
    setBusy(true);
    try {
      // Percent discounts carry over; a fixed discount is shared pro rata with the converted part.
      const proformaSubtotal = (proforma.items || []).reduce(
        (s, it) => s + (Number(it.sellPrice) || 0) * (Number(it.requestedQty) || 1),
        0
      );
      const isPercent = proforma.discountType === 'percent';
      const fixedShare =
        !isPercent && proformaSubtotal > 0 ? (Number(proforma.discount) || 0) * Math.min(1, planTotal / proformaSubtotal) : 0;
      const discountValue = isPercent ? Number(proforma.discountValue ?? proforma.discount) || 0 : Math.round(fixedShare * 1000) / 1000;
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
        date: new Date().toISOString(),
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
          ? { id: currentUser.id, name: currentUser.displayName, jobTitle: currentUser.jobTitle || '', signature: currentUser.signature || '', stamp: currentUser.stamp || '' }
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

      setInvoices((prev) => [finalInvoice, ...prev.filter((i) => i.id !== finalId && i.id !== proforma.id), updatedProforma]);
      if (plan.linkedSerials.length > 0) {
        const sold = new Set(plan.linkedSerials);
        await setWorkOrders((prev) =>
          prev.map((wo) =>
            wo.items.some((wi) => sold.has(wi.serialNumber))
              ? {
                  ...wo,
                  items: wo.items.map((wi) =>
                    sold.has(wi.serialNumber)
                      ? { ...wi, status: 'مباع', mfgStatus: wi.mfgStatus || (wi.status === 'جاهز' ? 'جاهز' : 'قيد التصنيع') }
                      : wi
                  ),
                }
              : wo
          )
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

      const woCount = await createRemainderWorkOrders();
      toast.success(
        `تم إصدار الفاتورة النهائية ${finalId}${plan.remainder.length > 0 ? '، وبقي جزء مفتوح في الفاتورة المبدئية' : ''}${
          woCount > 0 ? `، وأُنشئ ${woCount} أمر تصنيع للبقية` : ''
        }.`
      );
      onConverted();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'تعذّر التحويل.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="fixed inset-0 z-[110] bg-slate-900/50 flex items-end sm:items-center justify-center sm:p-4" onClick={() => !busy && onClose()}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="convert-title"
        className="bg-white w-full sm:max-w-3xl rounded-t-2xl sm:rounded-2xl shadow-2xl max-h-[92dvh] flex flex-col text-sm"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between gap-3 p-4 border-b border-slate-200">
          <h2 id="convert-title" className="font-black text-slate-800 flex items-center gap-2 min-w-0">
            <ArrowLeftRight className="w-5 h-5 text-emerald-600 shrink-0" aria-hidden="true" />
            <span className="truncate">تحويل {proforma.id} إلى فاتورة نهائية</span>
          </h2>
          <button type="button" disabled={busy} onClick={onClose} className="p-2 rounded-lg text-slate-500 hover:bg-slate-100" aria-label="إغلاق">
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-4 space-y-3 overflow-y-auto">
          {lines.length === 0 && <p className="text-center text-slate-500 py-6">كل بنود هذه الفاتورة حُوّلت مسبقاً.</p>}
          {lines.map((line) => {
            const d = decisions[line.index] ?? { linkedSerials: [], rest: 'keep' as const };
            const max = Math.floor(line.openQty);
            const rest = Math.max(0, line.openQty - d.linkedSerials.length);
            const elsewhere = takenElsewhere(line.index);
            return (
              <div key={line.index} className="rounded-xl border border-slate-200 p-3">
                <div className="flex flex-wrap items-baseline justify-between gap-2">
                  <div className="font-bold text-slate-800">
                    {line.item.desc}
                    {!line.isEstimate && (
                      <span className="ms-2 text-xs font-bold text-slate-500">{line.item.isMaterial ? 'مادة' : 'بند'} · ينتقل كما هو</span>
                    )}
                  </div>
                  <div className="text-xs text-slate-600 tabular-nums">
                    الكمية المفتوحة: <b>{line.openQty}</b> {line.item.unit || ''} · {formatCurrency(Number(line.item.sellPrice) || 0)} للوحدة
                  </div>
                </div>

                {line.isEstimate && (
                  <>
                    {line.candidates.length > 0 ? (
                      <div className="mt-2">
                        <div className="text-xs font-bold text-slate-600 mb-1">
                          ربط بمنتجات من نفس التقدير (غير مباعة وغير منقولة): {d.linkedSerials.length} من {max}
                        </div>
                        <ul className="grid sm:grid-cols-2 gap-1.5">
                          {line.candidates.map((p) => {
                            const checked = d.linkedSerials.includes(p.serialNumber);
                            const blocked = elsewhere.has(p.serialNumber) || (!checked && d.linkedSerials.length >= max);
                            const ready = statusLabel(p) === 'جاهز';
                            return (
                              <li key={p.serialNumber}>
                                <button
                                  type="button"
                                  disabled={blocked}
                                  onClick={() => toggleSerial(line.index, p.serialNumber, max)}
                                  className={`w-full flex items-center gap-2 rounded-lg border px-2 py-1.5 text-start ${
                                    checked ? 'border-emerald-400 bg-emerald-50' : 'border-slate-200 hover:bg-slate-50'
                                  } disabled:opacity-40`}
                                >
                                  {checked ? <CheckSquare className="w-4 h-4 text-emerald-600 shrink-0" /> : <Square className="w-4 h-4 text-slate-300 shrink-0" />}
                                  <span className="font-mono text-xs font-bold text-blue-700">{p.serialNumber}</span>
                                  <span className={`ms-auto text-[11px] font-bold rounded px-1.5 py-0.5 ${ready ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>
                                    {statusLabel(p)}
                                  </span>
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    ) : (
                      <p className="mt-2 text-xs text-slate-500">لا توجد منتجات مصنّعة أو قيد التصنيع من هذا التقدير متاحة للربط.</p>
                    )}
                    {rest > 0 && (
                      <fieldset className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                        <legend className="font-bold text-slate-600 mb-1">الباقي ({rest} {line.item.unit || 'وحدة'}):</legend>
                        <label className="inline-flex items-center gap-1.5 font-bold text-slate-700">
                          <input type="radio" name={`rest-${line.index}`} checked={d.rest === 'keep'} onChange={() => setRest(line.index, 'keep')} />
                          يبقى مفتوحاً في المبدئية
                        </label>
                        <label className="inline-flex items-center gap-1.5 font-bold text-slate-700">
                          <input type="radio" name={`rest-${line.index}`} checked={d.rest === 'sell'} onChange={() => setRest(line.index, 'sell')} />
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

        <div className="p-4 border-t border-slate-200 flex flex-wrap items-center gap-3 justify-between">
          <div className="text-xs text-slate-600">
            الفاتورة النهائية: <b className="text-base text-slate-900 tabular-nums">{plan.finalItems.length}</b> بند ·{' '}
            <b className="tabular-nums">{formatCurrency(planTotal)}</b> قبل الخصم
            {plan.remainder.length > 0 && (
              <span className="ms-2 inline-flex items-center gap-1 font-bold text-amber-700">
                <Factory className="w-3.5 h-3.5" /> يبقى جزء مفتوح وسيُسأل عن أوامر التصنيع
              </span>
            )}
          </div>
          <div className="flex gap-2">
            <button type="button" disabled={busy} onClick={onClose} className="px-4 py-2 rounded-lg font-bold text-slate-600 hover:bg-slate-100">
              إلغاء
            </button>
            <button
              type="button"
              disabled={busy || plan.finalItems.length === 0}
              onClick={() => void handleConvert()}
              className="px-5 py-2 rounded-lg font-bold bg-emerald-600 text-white hover:bg-emerald-700 disabled:opacity-50 inline-flex items-center gap-2"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ArrowLeftRight className="w-4 h-4" />}
              إصدار الفاتورة النهائية
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
