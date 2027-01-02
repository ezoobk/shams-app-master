import { Check } from 'lucide-react';
import type { ProductionStockLine } from '../../api/inventoryApi';
import { Button } from '../../components/ui/Button';
import { Modal } from '../../components/ui/Modal';
import { formatQty } from '../../config/inventory';
import { useInventory } from '../../context/InventoryContext';

interface Props {
  lines: ProductionStockLine[];
  /** A batch: how many pieces became ready with this save. */
  pieces?: number;
  onConfirm: () => void;
  onClose: () => void;
}

/** Shown before a product becomes «ready»: what is taken from stock with it. */
export function ReadyStockModal({ lines, pieces, onConfirm, onClose }: Props) {
  const { severalWarehouses, state, availableOf } = useInventory();
  const main = severalWarehouses ? state?.warehouses.find((w) => w.isDefault) : undefined;
  const taken = lines.filter((l) => l.onReady > 0);
  const skipped = lines.filter((l) => (l.problem === 'unlinked' || l.problem === 'unit') && l.planned > 0 && !l.settled && l.issued === 0);
  return (
    <Modal
      isOpen
      size="lg"
      onClose={onClose}
      title="سيتم صرف الكميات التالية حسب التقدير"
      description={`هذه البنود لم تُصرف بعد، وستُخصم من ${main ? `«${main.name}»` : 'المخزون'} عند ${pieces === undefined ? 'حفظ المنتج كجاهز' : `حفظ الكمية الجاهزة (القطع الجديدة: ${pieces})`}.`}
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            رجوع
          </Button>
          <Button icon={Check} data-autofocus onClick={onConfirm}>
            {pieces === undefined ? 'صرف وحفظ كجاهز' : 'صرف وحفظ'}
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <ul className="divide-y divide-border-subtle border border-border-subtle rounded-card">
          {taken.map((l) => {
            const available = main && l.materialId ? availableOf(l.materialId, main.id) : l.available;
            const short = available !== null && available < l.onReady;
            return (
              <li key={l.key} className="flex flex-wrap items-center gap-x-3 px-3 py-2.5 text-sm">
                <span className="flex-1 min-w-0 font-bold text-ink">{l.name}</span>
                {short && (
                  <span className="text-xs text-danger-ink">
                    المتوفر{' '}
                    <span className="tabular-nums" dir="ltr">
                      {formatQty(available!)}
                    </span>
                  </span>
                )}
                <span className="font-bold tabular-nums">
                  <span dir="ltr">{formatQty(l.onReady)}</span> <span className="font-normal text-ink-muted">{l.unit}</span>
                </span>
              </li>
            );
          })}
        </ul>
        {skipped.length > 0 && (
          <p className="rounded-control bg-warning-soft text-warning-ink px-3 py-2 text-sm">
            لن تُخصم البنود التالية، لأنها غير مرتبطة بمادة أو وحدتها مختلفة: {skipped.map((l) => l.name).join('، ')}. اصرفها من زر «صرف المواد».
          </p>
        )}
        <p className="text-sm text-ink-muted">لتغيير كمية{main ? ' أو الصرف من مخزن آخر' : ''} ارجع واصرف البند من زر «صرف المواد» بالكمية المستعملة فعلاً.</p>
      </div>
    </Modal>
  );
}
