import { useState } from 'react';
import { Factory } from 'lucide-react';
import { issueWorkOrders, type IssuedWorkOrders } from '../../api/workOrdersApi';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { ProductSpecsInline } from '../../components/ui/ProductSpecsInline';
import {
  issueProblem,
  issueSummaryText,
  resolveNumbering,
  summarizeIssue,
  type NumberingMode,
} from '../../config/productionBatch';
import { logAudit } from '../../context/AuditLogContext';
import { useSettings } from '../../context/SettingsContext';
import { useToast } from '../../context/ToastContext';
import type { WorkOrderItem } from '../../types';

export interface IssueProduct {
  item: { id?: string | number; desc?: string };
  qty: number;
}

interface Props {
  products: IssueProduct[];
  /** Where the products come from, for the log: «من التقدير». */
  source: string;
  customerName?: string;
  notes?: string;
  proformaId?: string;
  intro: string;
  cancelLabel?: string;
  onClose: () => void;
  onIssued: (result: IssuedWorkOrders) => void;
}

const MODES: Array<{ mode: NumberingMode; label: string; hint: string }> = [
  { mode: 'unit', label: 'رقم لكل وحدة', hint: 'أمر مستقل ورقم تصنيع لكل قطعة' },
  { mode: 'batch', label: 'دفعة برقم واحد', hint: 'القطع كلها سطر واحد بكمية' },
];

/** Asks, for each product, whether every piece gets its own number or all of them one batch number. */
export function IssueWorkOrdersModal({
  products,
  source,
  customerName,
  notes,
  proformaId,
  intro,
  cancelLabel = 'إلغاء',
  onClose,
  onIssued,
}: Props) {
  const { appSettings } = useSettings();
  const toast = useToast();
  const usual = resolveNumbering(appSettings.workOrderNumbering);
  const [modes, setModes] = useState<NumberingMode[]>(() => products.map(() => usual));
  const [busy, setBusy] = useState(false);

  const lines = products.map((p, i) => ({ desc: p.item.desc, qty: Number(p.qty), mode: modes[i] }));
  const problem = issueProblem(lines);
  const text = issueSummaryText(summarizeIssue(lines));

  const issue = async () => {
    setBusy(true);
    const res = await issueWorkOrders({
      lines: products.map((p, i) => ({ item: p.item, qty: Number(p.qty), mode: modes[i] })),
      customerName,
      notes,
      proformaId,
    });
    setBusy(false);
    if (!res.success || !res.data) {
      toast.error(res.error || 'تعذّر إصدار أوامر التصنيع.');
      return;
    }
    const { orderIds } = res.data;
    const range = orderIds.length > 1 ? `${orderIds[0]} … ${orderIds[orderIds.length - 1]}` : orderIds[0];
    logAudit({
      actionType: 'create',
      entityType: 'أوامر التصنيع',
      entityId: orderIds[0],
      title: `إصدار أوامر تصنيع ${source}: ${range}`,
      details: `${text} | ${lines.map((l) => `${l.desc || 'منتج'} × ${l.qty}`).join('، ')}`,
      targetCollection: 'work_orders',
      nextState: { orderIds },
    });
    window.dispatchEvent(new CustomEvent('shams-db-change', { detail: 'work_orders' }));
    toast.success(`أُصدر ${text}.`);
    onIssued(res.data);
  };

  const choice = (name: string, value: NumberingMode | null, onPick: (m: NumberingMode) => void) =>
    MODES.map(({ mode, label, hint }) => (
      <label key={mode} title={hint} className="inline-flex items-center gap-1.5 min-h-9 text-sm text-ink cursor-pointer">
        <input
          type="radio"
          name={name}
          className="w-4 h-4 accent-brand-primary"
          checked={value === mode}
          onChange={() => onPick(mode)}
        />
        {label}
      </label>
    ));

  return (
    <Modal
      isOpen
      onClose={() => !busy && onClose()}
      size="lg"
      closeOnBackdrop={false}
      title={
        <span className="flex items-center gap-2">
          <Factory className="w-5 h-5 text-brand-primary" aria-hidden="true" />
          إصدار أوامر تصنيع
        </span>
      }
      description={intro}
      footer={
        <div className="flex flex-wrap items-center justify-between gap-3 w-full">
          <p role="status" className={`text-sm ${problem ? 'text-danger-ink' : 'text-ink'}`}>
            {problem ?? (
              <>
                سيصدر: <b>{text}</b>
              </>
            )}
          </p>
          <div className="flex gap-2">
            <Button variant="secondary" disabled={busy} onClick={onClose}>
              {cancelLabel}
            </Button>
            <Button icon={Factory} loading={busy} disabled={problem !== null} onClick={() => void issue()}>
              إصدار الأوامر
            </Button>
          </div>
        </div>
      }
    >
      <div className="space-y-3">
        <dl className="text-xs text-ink-muted space-y-1">
          <div>
            <dt className="inline font-bold text-ink">رقم لكل وحدة: </dt>
            <dd className="inline">لما تحتاج كل قطعة منه رقماً خاصاً، مثل البيوت المتنقلة.</dd>
          </div>
          <div>
            <dt className="inline font-bold text-ink">دفعة برقم واحد: </dt>
            <dd className="inline">للقطع المتماثلة، مثل الكراسي والأبواب. تُتابَع الكمية الجاهزة والمباعة والمنقولة.</dd>
          </div>
        </dl>
        {products.length > 1 && (
          <fieldset className="flex flex-wrap items-center gap-x-4 rounded-control bg-surface-muted px-3 py-1.5">
            <legend className="sr-only">ترقيم كل الأصناف</legend>
            <span className="text-sm font-bold text-ink">كل الأصناف:</span>
            {choice('issue-all', modes.every((m) => m === modes[0]) ? modes[0] : null, (m) => setModes(products.map(() => m)))}
          </fieldset>
        )}
        <ul className="divide-y divide-border-subtle rounded-control border border-border-subtle">
          {products.map((p, i) => (
            <li key={i} className="p-3">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <span className="font-semibold text-ink">{p.item.desc || 'منتج'}</span>
                <span className="text-sm text-ink-muted">
                  الكمية: <b className="text-ink tabular-nums">{p.qty}</b>
                </span>
              </div>
              <div className="text-xs text-ink-muted">
                <ProductSpecsInline item={p.item as WorkOrderItem} valueClassName="" />
              </div>
              <fieldset className="mt-1 flex flex-wrap gap-x-4">
                <legend className="sr-only">ترقيم {p.item.desc || 'المنتج'}</legend>
                {choice(`issue-${i}`, modes[i], (m) => setModes((prev) => prev.map((x, at) => (at === i ? m : x))))}
              </fieldset>
            </li>
          ))}
        </ul>
      </div>
    </Modal>
  );
}
