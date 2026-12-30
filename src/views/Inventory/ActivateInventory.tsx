import { useMemo, useState } from 'react';
import { Boxes, Power } from 'lucide-react';
import { activateInventory } from '../../api/inventoryApi';
import { Button } from '../../components/ui/Button';
import { Card } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { isKitKind, normalizeMaterialId } from '../../config/compositeMaterials';
import { isTimeUnit } from '../../config/inventory';
import { lastPurchases } from '../../config/materialDetails';
import { useConfirm } from '../../context/ConfirmContext';
import { useInventory } from '../../context/InventoryContext';
import { useMaterials } from '../../context/MaterialsContext';
import { usePurchases } from '../../context/PurchasesContext';
import { useToast } from '../../context/ToastContext';
import { StockEntryTable, filledLines, type StockEntries } from './StockEntryTable';

/** Shown until stock is switched on: what it does, then the first count. */
export function ActivateInventory({ again, canManage }: { again: boolean; canManage: boolean }) {
  const { masterMaterials } = useMaterials();
  const { purchaseInvoices } = usePurchases();
  const { state, refresh } = useInventory();
  const toast = useToast();
  const confirm = useConfirm();
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [trackNew, setTrackNew] = useState(true);
  const [skipped, setSkipped] = useState<ReadonlySet<string>>(
    () => new Set(masterMaterials.filter((m) => isTimeUnit(m.unit)).map((m) => normalizeMaterialId(m.id)))
  );
  const [typed, setTyped] = useState<StockEntries>({});

  const rows = useMemo(
    () =>
      masterMaterials
        .filter((m) => !isKitKind(m.kind) && m.isActive !== false && m.name)
        .map((m) => ({ id: normalizeMaterialId(m.id), name: m.name, unit: m.unit || 'بدون وحدة', code: m.code, barcode: m.barcode })),
    [masterMaterials]
  );
  /** Suggested costs: the average before a pause, the last purchase, or the price on the card. */
  const costs = useMemo(() => {
    const bought = lastPurchases(purchaseInvoices, masterMaterials);
    const before = new Map((state?.items ?? []).map((i) => [normalizeMaterialId(i.materialId), i.avgCost]));
    return new Map(
      masterMaterials.map((m) => {
        const id = normalizeMaterialId(m.id);
        const cost = before.get(id) || bought.get(id)?.price || Number(m.defaultPrice) || 0;
        return [id, cost > 0 ? String(Math.round(cost * 1000) / 1000) : ''];
      })
    );
  }, [masterMaterials, purchaseInvoices, state]);
  const entries = useMemo<StockEntries>(
    () => Object.fromEntries(rows.map((r) => [r.id, { qty: typed[r.id]?.qty ?? '', cost: typed[r.id]?.cost ?? costs.get(r.id) ?? '' }])),
    [rows, typed, costs]
  );

  const submit = async () => {
    const lines = filledLines(rows, entries, { keepEmpty: true, skipped });
    const empty = rows.filter((r) => !skipped.has(r.id) && !entries[r.id].qty.trim()).length;
    const ok = await confirm({
      title: 'تفعيل المخزون',
      message:
        `عدد المواد التي ستُتابع من الآن: ${lines.length}.` +
        (empty > 0 ? `\nمواد لم تكتب كميتها وستبدأ من صفر: ${empty}. يمكنك إدخالها لاحقاً بالجرد.` : '') +
        '\nالفواتير وأوامر التصنيع المسجلة قبل الآن لن تغيّر هذه الأرصدة.',
      confirmLabel: 'تفعيل',
      variant: 'primary',
    });
    if (!ok) return;
    setSaving(true);
    const res = await activateInventory({ lines, trackNew });
    setSaving(false);
    if (!res.success) {
      toast.error(res.error || 'تعذر تفعيل المخزون.');
      return;
    }
    toast.success('تم تفعيل المخزون');
    await refresh();
  };

  if (!open) {
    return (
      <div data-guide="inv-activate">
        <EmptyState
          icon={Boxes}
          title={again ? 'المخزون متوقف' : 'المخزون غير مفعّل بعد'}
          description={
            again
              ? 'لم تُسجل حركات منذ إيقافه. لتشغيله من جديد عُدّ المواد واكتب الكميات الموجودة الآن.'
              : 'بعد التفعيل يزيد رصيد المادة عند شرائها، وينقص عند بيعها أو صرفها لأمر تصنيع. تبدأ بكتابة الكميات الموجودة الآن.'
          }
          action={
            canManage ? (
              <Button icon={Power} onClick={() => setOpen(true)}>
                {again ? 'إعادة التفعيل بجرد جديد' : 'بدء التفعيل'}
              </Button>
            ) : (
              <p className="text-sm text-ink-muted">يفعّله مدير النظام.</p>
            )
          }
        />
      </div>
    );
  }

  return (
    <Card data-guide="inv-activate" className="space-y-4">
      <div>
        <h2 className="text-base font-bold text-ink">الكميات الموجودة الآن</h2>
        <p className="text-sm text-ink-muted mt-1">
          اكتب ما عندك من كل مادة بوحدتها، وراجع تكلفة الوحدة المقترحة. أزل العلامة عن المواد التي لا تريد متابعة رصيدها، مثل الخدمات. الأجور المحسوبة بالساعة أو اليوم غير محددة.
        </p>
      </div>
      {rows.length === 0 ? (
        <EmptyState icon={Boxes} title="لا توجد مواد بعد" description="يمكنك التفعيل الآن، وكل مادة تضيفها بعد ذلك تبدأ من صفر." />
      ) : (
        <StockEntryTable
          rows={rows}
          entries={entries}
          onChange={(id, patch) => setTyped((prev) => ({ ...prev, [id]: { ...entries[id], ...patch } }))}
          qtyLabel="الكمية"
          costLabel="تكلفة الوحدة"
          skipped={skipped}
          onToggle={(id) =>
            setSkipped((prev) => {
              const next = new Set(prev);
              if (!next.delete(id)) next.add(id);
              return next;
            })
          }
        />
      )}
      <label className="flex items-start gap-3 min-h-11 cursor-pointer">
        <input type="checkbox" className="mt-1 h-4 w-4 accent-brand-primary" checked={trackNew} onChange={(e) => setTrackNew(e.target.checked)} />
        <span className="text-sm">
          <span className="block font-bold text-ink">متابعة المواد الجديدة تلقائياً</span>
          <span className="block text-ink-muted">كل مادة تُضاف لاحقاً يبدأ رصيدها من صفر دون أن تفعّلها بنفسك.</span>
        </span>
      </label>
      <div className="flex flex-wrap justify-end gap-2">
        <Button variant="secondary" onClick={() => setOpen(false)}>
          رجوع
        </Button>
        <Button icon={Power} loading={saving} onClick={() => void submit()}>
          تفعيل المخزون
        </Button>
      </div>
    </Card>
  );
}
