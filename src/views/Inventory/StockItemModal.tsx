import { useState } from 'react';
import { updateStockItem } from '../../api/inventoryApi';
import { Button } from '../../components/ui/Button';
import { Field, NumberInput } from '../../components/ui/Field';
import { Modal } from '../../components/ui/Modal';
import { formatQty, type StockItem } from '../../config/inventory';
import { normalizeMaterialId } from '../../config/compositeMaterials';
import { useConfirm } from '../../context/ConfirmContext';
import { useInventory } from '../../context/InventoryContext';
import { useToast } from '../../context/ToastContext';
import type { MasterMaterial } from '../../types';
import { formatCurrency } from '../../utils/formatters';
import { StockMovements } from './StockMovements';

interface Props {
  material: MasterMaterial;
  /** Undefined for a material stock does not follow. */
  item?: StockItem;
  canAdjust: boolean;
  onClose: () => void;
}

/** One material: its balance and movements, the reorder level, and following it or not. */
export function StockItemModal({ material, item, canAdjust, onClose }: Props) {
  const { refresh, state, severalWarehouses } = useInventory();
  const toast = useToast();
  const confirm = useConfirm();
  const tracked = !!item?.tracked;
  const [level, setLevel] = useState(item?.reorderLevel == null ? '' : String(item.reorderLevel));
  const [qty, setQty] = useState('');
  const [cost, setCost] = useState(String(item?.avgCost || material.defaultPrice || ''));
  const [saving, setSaving] = useState(false);

  const save = async (body: Parameters<typeof updateStockItem>[1], done: string, close = false) => {
    setSaving(true);
    const res = await updateStockItem(normalizeMaterialId(material.id), body);
    setSaving(false);
    if (!res.success) {
      toast.error(res.error || 'تعذر الحفظ.');
      return;
    }
    toast.success(done);
    void refresh();
    if (close) onClose();
  };

  const stop = async () => {
    const ok = await confirm({
      title: 'إيقاف متابعة المادة',
      message: `لن يتغير رصيد «${material.name}» بالبيع أو الشراء بعد الآن. تبقى حركاتها السابقة، وتعيد متابعتها لاحقاً بعدّ جديد.`,
      confirmLabel: 'إيقاف المتابعة',
      variant: 'danger',
    });
    if (ok) await save({ tracked: false }, 'توقفت متابعة المادة', true);
  };

  return (
    <Modal isOpen size="xl" onClose={onClose} title={material.name} description={material.unit ? `الوحدة: ${material.unit}` : undefined}>
      <div className="space-y-5">
        {tracked && item ? (
          <>
            <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm">
              <Fact label="الرصيد" value={formatQty(item.qty)} />
              {item.avgCost !== undefined && <Fact label="متوسط التكلفة" value={item.avgCost == null ? '—' : formatCurrency(item.avgCost)} />}
              {item.value !== undefined && <Fact label="قيمة الرصيد" value={formatCurrency(item.value)} />}
              {item.lastPurchaseOn && <Fact label="آخر شراء" value={item.lastPurchaseOn} />}
            </dl>
            {severalWarehouses && (
              <ul className="flex flex-wrap gap-2 text-sm">
                {state!.warehouses.filter((w) => w.isActive || item.byWarehouse[w.id]).map((w) => (
                  <li key={w.id} className="rounded-control bg-surface-muted px-3 py-1.5">
                    {w.name}:{' '}
                    <span className="font-bold tabular-nums" dir="ltr">
                      {formatQty(item.byWarehouse[w.id] ?? 0)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
            {canAdjust && (
              <form
                className="flex flex-wrap items-end gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  void save({ reorderLevel: level.trim() === '' ? null : Number(level) }, 'حُفظ حد الطلب');
                }}
              >
                <Field label="حد الطلب" className="w-44">
                  {({ id }) => <NumberInput id={id} dir="ltr" min={0} step="any" value={level} onChange={(e) => setLevel(e.target.value)} />}
                </Field>
                <Button type="submit" variant="secondary" loading={saving}>
                  حفظ الحد
                </Button>
                <Button variant="ghost" className="text-danger-ink" disabled={saving} onClick={() => void stop()}>
                  إيقاف المتابعة
                </Button>
                <p className="basis-full text-xs text-ink-muted">تظهر المادة في النواقص عندما يصل رصيدها إلى هذا الحد. اتركه فارغاً إن لم ترد تنبيهاً.</p>
              </form>
            )}
          </>
        ) : (
          <div className="rounded-card bg-surface-muted p-4 space-y-3">
            <p className="text-sm text-ink">هذه المادة غير متابَعة، فلا يتغير لها رصيد.</p>
            {canAdjust && (
              <form
                className="flex flex-wrap items-end gap-2"
                onSubmit={(e) => {
                  e.preventDefault();
                  void save({ tracked: true, qty: Number(qty) || 0, unitCost: Number(cost) > 0 ? Number(cost) : null }, 'بدأت متابعة المادة', true);
                }}
              >
                <Field label="الكمية الموجودة الآن" className="w-44">
                  {({ id }) => <NumberInput id={id} dir="ltr" min={0} step="any" value={qty} onChange={(e) => setQty(e.target.value)} />}
                </Field>
                <Field label="تكلفة الوحدة" className="w-44">
                  {({ id }) => <NumberInput id={id} dir="ltr" min={0} step="any" value={cost} onChange={(e) => setCost(e.target.value)} />}
                </Field>
                <Button type="submit" loading={saving}>
                  بدء المتابعة
                </Button>
              </form>
            )}
          </div>
        )}
        <section className="space-y-2">
          <h3 className="text-sm font-bold text-ink">حركة المادة</h3>
          <StockMovements materialId={normalizeMaterialId(material.id)} />
        </section>
      </div>
    </Modal>
  );
}

const Fact = ({ label, value }: { label: string; value: string }) => (
  <div className="rounded-control bg-surface-muted px-3 py-2">
    <dt className="text-xs text-ink-muted">{label}</dt>
    <dd className="font-bold text-ink tabular-nums" dir="ltr">
      {value}
    </dd>
  </div>
);
