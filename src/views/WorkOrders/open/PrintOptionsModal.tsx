import React, { useMemo, useState } from 'react';
import { Modal } from '../../../components/ui/Modal';
import { Button } from '../../../components/ui/Button';
import {
  computeOpenOrderTotals,
  customerFacingLines,
  openOrderPrintContent,
  OPEN_ORDER_LINE_KIND_LABELS,
  OPEN_ORDER_PRESENTATIONS,
  OPEN_ORDER_PRESENTATION_LABELS,
  type OpenOrderLine,
  type OpenOrderPresentation,
} from '../../../config/openWorkOrder';
import { formatCurrency } from '../../../utils/formatters';

export interface PrintOptionsModalProps {
  lines: OpenOrderLine[];
  markupPercent: number;
  /** Lines left out the last time this order was printed. */
  initialExcluded: ReadonlySet<string>;
  onClose: () => void;
  onConfirm: (presentation: OpenOrderPresentation, excluded: ReadonlySet<string>) => void;
}

/** Asked at print / PDF time: how the customer sees the contractor's percentage, and which lines are listed. */
export const PrintOptionsModal: React.FC<PrintOptionsModalProps> = ({ lines, markupPercent, initialExcluded, onClose, onConfirm }) => {
  const [choice, setChoice] = useState<OpenOrderPresentation>('cost_plus_markup');
  const [excluded, setExcluded] = useState<ReadonlySet<string>>(initialExcluded);
  const rows = useMemo(
    () => customerFacingLines(lines, markupPercent, choice).filter((l) => !l.isMarkup),
    [lines, markupPercent, choice]
  );
  const included = rows.filter((l) => !excluded.has(l.id)).length;

  const priced = choice !== 'quantities';
  const printed = useMemo(() => openOrderPrintContent(lines, markupPercent, choice, excluded), [lines, markupPercent, choice, excluded]);
  const due = useMemo(() => computeOpenOrderTotals(lines, markupPercent).due, [lines, markupPercent]);

  const toggle = (id: string) => {
    const next = new Set(excluded);
    if (!next.delete(id)) next.add(id);
    setExcluded(next);
  };

  return (
    <Modal
      isOpen
      onClose={onClose}
      title="طباعة أو تصدير أمر العمل"
      size="lg"
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button onClick={() => onConfirm(choice, excluded)} disabled={rows.length > 0 && included === 0}>
            معاينة الطباعة
          </Button>
        </>
      }
    >
      <div className="space-y-5">
        <fieldset className="space-y-2">
          <legend className="text-sm font-semibold text-ink mb-2">طريقة عرض الأسعار للعميل</legend>
          {OPEN_ORDER_PRESENTATIONS.map((p) => (
            <label
              key={p}
              className={`flex items-start gap-3 p-3 rounded-control border cursor-pointer ${
                choice === p ? 'border-brand-primary bg-brand-soft' : 'border-border-subtle'
              }`}
            >
              <input
                type="radio"
                name="open-order-presentation"
                className="mt-1"
                checked={choice === p}
                onChange={() => setChoice(p)}
              />
              <span>
                <span className="block font-semibold text-ink">{OPEN_ORDER_PRESENTATION_LABELS[p].title}</span>
                <span className="block text-xs text-ink-muted mt-0.5">{OPEN_ORDER_PRESENTATION_LABELS[p].hint}</span>
              </span>
            </label>
          ))}
        </fieldset>

        {rows.length > 0 && (
          <fieldset>
            <legend className="text-sm font-semibold text-ink">البنود التي تُطبع</legend>
            <div className="my-2 flex flex-wrap items-center gap-2">
              <span className="text-xs text-ink-muted me-auto">
                {included} من {rows.length}
              </span>
              <Button variant="ghost" size="sm" onClick={() => setExcluded(new Set())} disabled={included === rows.length}>
                تحديد الكل
              </Button>
              <Button variant="ghost" size="sm" onClick={() => setExcluded(new Set(rows.map((l) => l.id)))} disabled={included === 0}>
                إلغاء الكل
              </Button>
            </div>
            <ul className="max-h-72 overflow-y-auto divide-y divide-border-subtle rounded-card border border-border-subtle">
              {rows.map((l) => (
                <li key={l.id}>
                  <label className="flex items-start gap-3 px-3 py-2.5 text-sm cursor-pointer hover:bg-surface-muted">
                    <input
                      type="checkbox"
                      className="mt-1 h-4 w-4 shrink-0 accent-brand-primary"
                      checked={!excluded.has(l.id)}
                      onChange={() => toggle(l.id)}
                    />
                    <span className="min-w-0 flex-1">
                      <span className="block text-ink whitespace-pre-line break-words">{l.desc || 'بند بلا بيان'}</span>
                      <span className="block text-xs text-ink-muted">
                        {[l.kind && OPEN_ORDER_LINE_KIND_LABELS[l.kind], l.date].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                    <bdi className="font-mono text-ink">{priced ? formatCurrency(l.total) : `${l.qty} ${l.unit}`}</bdi>
                  </label>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-ink-muted" role="status">
              {included === 0
                ? 'اختر بنداً واحداً على الأقل.'
                : priced && printed.partial
                  ? `تحمل الورقة إجمالي البنود المطبوعة فقط (${formatCurrency(printed.total)}) دون المستحق والدفعات. قيمة الأمر والفاتورة النهائية ${formatCurrency(due)}.`
                  : null}
            </p>
          </fieldset>
        )}
      </div>
    </Modal>
  );
};
