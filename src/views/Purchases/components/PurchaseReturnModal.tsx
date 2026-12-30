import { useState } from 'react';
import { Undo2 } from 'lucide-react';
import { returnPurchase } from '../../../api/purchasesApi';
import { Button } from '../../../components/ui/Button';
import { Field, Input, NumberInput } from '../../../components/ui/Field';
import { Modal } from '../../../components/ui/Modal';
import { applyPurchaseReturn } from '../../../config/purchaseCosts';
import { formatQty } from '../../../config/inventory';
import { useToast } from '../../../context/ToastContext';
import type { PurchaseInvoice } from '../../../types';
import { formatCurrency } from '../../../utils/formatters';

/** Chooses what goes back to the supplier; the total owed goes down with it. */
export function PurchaseReturnModal({ invoice, onClose }: { invoice: PurchaseInvoice; onClose: () => void }) {
  const toast = useToast();
  const [typed, setTyped] = useState<Record<number, string>>({});
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);
  const lines = invoice.items.flatMap((item, index) => {
    const qty = Number(typed[index]) || 0;
    return qty > 0 ? [{ index, returned: (Number(item.returnedQty) || 0) + qty }] : [];
  });
  const result = applyPurchaseReturn(invoice, lines);
  const problem = typeof result === 'string' ? result : null;
  const paid = Number(invoice.paidAmount) || 0;
  const credit = typeof result === 'string' ? 0 : Math.max(0, paid - result.netTotal);

  const save = async () => {
    if (saving || problem || lines.length === 0) return;
    setSaving(true);
    const res = await returnPurchase(invoice.id, lines, reason.trim());
    setSaving(false);
    if (!res.success) {
      toast.error(res.error || 'تعذّر إرجاع البضاعة.');
      return;
    }
    toast.success(`سُجّل المرتجع بقيمة ${formatCurrency(res.data?.amount ?? 0)}`);
    onClose();
  };

  return (
    <Modal
      isOpen
      size="lg"
      onClose={onClose}
      closeOnBackdrop={false}
      title={`إرجاع إلى «${invoice.supplierName}»`}
      description="اكتب ما أرجعته من كل بند. ينقص إجمالي الفاتورة، وتخرج المواد من المخزون."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button icon={Undo2} loading={saving} disabled={!!problem || lines.length === 0} onClick={() => void save()}>
            تسجيل المرتجع
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <ul className="divide-y divide-border-subtle border border-border-subtle rounded-card">
          {invoice.items.map((item, index) =>
            Number(item.qty) > 0 ? (
              <li key={item.id || index} className="px-3 py-2.5 flex flex-wrap items-center gap-x-3 gap-y-2">
                <div className="min-w-0 flex-1 basis-40">
                  <div className="font-bold text-sm text-ink break-words">{item.itemName}</div>
                  <div className="text-xs text-ink-muted">
                    في الفاتورة <bdi className="tabular-nums">{formatQty(Number(item.qty))}</bdi> {item.unit} بسعر{' '}
                    <bdi className="tabular-nums">{formatCurrency(item.unitPrice)}</bdi>
                  </div>
                </div>
                <label className="flex items-center gap-2 text-xs text-ink-muted">
                  المرتجع
                  <NumberInput
                    dir="ltr"
                    className="w-28 text-center"
                    min={0}
                    max={Number(item.qty)}
                    step="any"
                    aria-label={`المرتجع من ${item.itemName}`}
                    value={typed[index] ?? ''}
                    onChange={(e) => setTyped((prev) => ({ ...prev, [index]: e.target.value }))}
                  />
                </label>
              </li>
            ) : null
          )}
        </ul>
        <Field label="السبب">{({ id }) => <Input id={id} maxLength={300} placeholder="مثال: تالف" value={reason} onChange={(e) => setReason(e.target.value)} />}</Field>
        {problem ? (
          <p role="alert" className="rounded-control bg-danger-soft text-danger-ink px-3 py-2 text-sm">
            {problem}
          </p>
        ) : (
          lines.length > 0 &&
          typeof result !== 'string' && (
            <div role="status" className="rounded-control bg-surface-muted px-3 py-2 text-sm text-ink space-y-1">
              <p>
                قيمة المرتجع <bdi className="font-bold tabular-nums">{formatCurrency(result.amount)}</bdi>، ويصير صافي الفاتورة{' '}
                <bdi className="font-bold tabular-nums">{formatCurrency(result.netTotal)}</bdi>.
              </p>
              {credit > 0 && (
                <p>
                  دفعت أكثر من الصافي الجديد: <bdi className="font-bold tabular-nums">{formatCurrency(credit)}</bdi> تُسدَّد بها فواتيره الأخرى، والباقي رصيد لك عنده.
                </p>
              )}
            </div>
          )
        )}
      </div>
    </Modal>
  );
}
