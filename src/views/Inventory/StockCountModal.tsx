import { useMemo, useState } from 'react';
import { FileDown, Save } from 'lucide-react';
import { saveAdjustment } from '../../api/inventoryApi';
import { Button } from '../../components/ui/Button';
import { Field, Input } from '../../components/ui/Field';
import { Modal } from '../../components/ui/Modal';
import { ADJUST_REASONS } from '../../config/inventory';
import { useInventory } from '../../context/InventoryContext';
import { useToast } from '../../context/ToastContext';
import { downloadSheet } from '../../utils/excelSheet';
import { localDateISO } from '../../utils/localDate';
import { WarehouseField } from './WarehouseField';
import { StockEntryTable, filledLines, type StockEntries, type StockEntryRow } from './StockEntryTable';

interface Props {
  /** 'set': a count (what was found). 'add': an adjustment (what was added or lost). */
  mode: 'set' | 'add';
  rows: Array<StockEntryRow & { byWarehouse: Record<string, number> }>;
  onClose: () => void;
  onSaved: () => void;
}

export function StockCountModal({ mode, rows: all, onClose, onSaved }: Props) {
  const { refresh, state, severalWarehouses } = useInventory();
  const [warehouse, setWarehouse] = useState<string | null>(null);
  const warehouseId = warehouse ?? state?.warehouses.find((w) => w.isDefault)?.id ?? '';
  // One warehouse is counted at a time, even when only one is in use: a return may have left some in a stopped one.
  const rows = useMemo(() => all.map((r) => ({ ...r, onHand: r.byWarehouse[warehouseId] ?? 0 })), [all, warehouseId]);
  const toast = useToast();
  const [entries, setEntries] = useState<StockEntries>({});
  const [reason, setReason] = useState<string>(mode === 'set' ? 'جرد' : '');
  const [saving, setSaving] = useState(false);
  const lines = useMemo(() => filledLines(rows, entries).filter((l) => mode === 'set' || l.qty !== 0), [rows, entries, mode]);

  const save = async () => {
    if (saving) return;
    setSaving(true);
    const res = await saveAdjustment({ mode, reason: reason.trim(), warehouseId, lines });
    setSaving(false);
    if (!res.success) {
      toast.error(res.error || 'تعذر الحفظ.');
      return;
    }
    toast.success(res.data?.changed ? `حُفظ ${res.data.id}: تغيّر رصيد ${res.data.changed} مادة` : 'حُفظ الجرد، والأرصدة مطابقة');
    onSaved();
    onClose();
    void refresh();
  };

  return (
    <Modal
      isOpen
      size="xl"
      closeOnBackdrop={false}
      onClose={onClose}
      title={mode === 'set' ? 'جرد المواد' : 'تسوية الكميات'}
      description={
        mode === 'set'
          ? 'اكتب الكمية التي وجدتها. المواد التي تتركها فارغة لا تتغير.'
          : 'اكتب الكمية المضافة، أو الناقصة بإشارة سالب مثل ‎-3. لا تستعملها للبيع أو الشراء.'
      }
      footer={
        <>
          <span className="me-auto text-sm text-ink-muted">{lines.length} مادة</span>
          {mode === 'set' && (
            <Button
              variant="secondary"
              icon={FileDown}
              title="ورقة بأسماء المواد وخانة فارغة، تطبعها وتعدّ بها"
              onClick={() => downloadSheet(`ورقة جرد ${severalWarehouses ? `${state?.warehouses.find((w) => w.id === warehouseId)?.name} ` : ''}${localDateISO()}`, ['الكود', 'المادة', 'الوحدة', 'الرصيد المسجل', 'الموجود'], rows.map((r) => [r.code ?? '', r.name, r.unit, r.onHand ?? 0, '']))}
            >
              ورقة الجرد
            </Button>
          )}
          <Button variant="secondary" onClick={onClose}>
            إلغاء
          </Button>
          <Button icon={Save} loading={saving} disabled={lines.length === 0 || !reason.trim()} onClick={() => void save()}>
            حفظ
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <WarehouseField
          value={warehouseId}
          onChange={setWarehouse}
          // What is typed was counted in this warehouse; it must not move to another one unnoticed.
          disabled={lines.length > 0}
          hint={lines.length > 0 ? 'الكميات المكتوبة لهذا المخزن. احفظها أو امسحها لتختار غيره.' : mode === 'set' ? 'كل جرد لمخزن واحد. اكتب ما وجدته فيه وحده.' : undefined}
        />
        <Field label="السبب" required hint={mode === 'add' ? 'يظهر في حركة كل مادة.' : undefined}>
          {({ id }) => (
            <>
              <Input id={id} list={`${id}-reasons`} maxLength={300} value={reason} onChange={(e) => setReason(e.target.value)} />
              <datalist id={`${id}-reasons`}>
                {ADJUST_REASONS.map((r) => (
                  <option key={r} value={r} />
                ))}
              </datalist>
            </>
          )}
        </Field>
        <StockEntryTable
          rows={rows}
          entries={entries}
          onChange={(id, patch) => setEntries((prev) => ({ ...prev, [id]: { ...(prev[id] ?? { qty: '', cost: '' }), ...patch } }))}
          qtyLabel={mode === 'set' ? 'الموجود' : 'الفرق'}
          mode={mode}
        />
      </div>
    </Modal>
  );
}
