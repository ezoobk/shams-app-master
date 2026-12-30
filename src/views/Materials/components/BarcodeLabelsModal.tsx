import { useMemo, useState } from 'react';
import { Barcode, Printer, Search } from 'lucide-react';
import { printHtmlInIsolatedIframe } from '../../../components/print/thermalPrintUtils';
import { Button } from '../../../components/ui/Button';
import { EmptyState } from '../../../components/ui/EmptyState';
import { Field, Input, NumberInput, Select } from '../../../components/ui/Field';
import { Modal } from '../../../components/ui/Modal';
import { code128Svg, newBarcodes } from '../../../config/barcode';
import { normalizeMaterialId } from '../../../config/compositeMaterials';
import { normalizePriceTiers } from '../../../config/linePricing';
import { activeMaterials } from '../../../config/materialDetails';
import { useToast } from '../../../context/ToastContext';
import type { MasterMaterial } from '../../../types';
import { formatCurrency } from '../../../utils/formatters';
import { normalizeSearchText } from '../../../utils/searchText';
import { barcodeLabelsHtml, type LabelSize } from '../barcodeLabels';

interface Props {
  materials: MasterMaterial[];
  canEdit: boolean;
  /** Saves these materials with their new barcodes. */
  onAssign: (changed: MasterMaterial[]) => Promise<boolean>;
  onClose: () => void;
}

const MAX_LABELS = 1000;

/** Prints barcode labels, and gives a barcode to materials that came without one. */
export function BarcodeLabelsModal({ materials, canEdit, onAssign, onClose }: Props) {
  const toast = useToast();
  const [copies, setCopies] = useState<Record<string, string>>({});
  const [query, setQuery] = useState('');
  const [size, setSize] = useState<LabelSize>('a4');
  const [withPrice, setWithPrice] = useState(false);
  const [saving, setSaving] = useState(false);
  const active = useMemo(() => activeMaterials(materials).filter((m) => m.name).sort((a, b) => a.name.localeCompare(b.name, 'ar')), [materials]);
  const missing = active.filter((m) => !m.barcode);
  const words = normalizeSearchText(query).split(' ').filter(Boolean);
  const shown = active.filter((m) => {
    const text = normalizeSearchText([m.name, m.shortName, m.code, m.barcode].filter(Boolean).join(' '));
    return words.every((w) => text.includes(w));
  });
  const count = (m: MasterMaterial) => Math.min(MAX_LABELS, Math.max(0, Math.floor(Number(copies[normalizeMaterialId(m.id)]) || 0)));
  const chosen = active.filter((m) => m.barcode && code128Svg(m.barcode) && count(m) > 0);
  const total = chosen.reduce((s, m) => s + count(m), 0);

  const assign = async () => {
    setSaving(true);
    const codes = newBarcodes(materials, missing.length);
    const ok = await onAssign(missing.map((m, i) => ({ ...m, barcode: codes[i] })));
    setSaving(false);
    if (ok) toast.success(`أُنشئ باركود لـ ${codes.length} مادة`);
  };

  const print = async () => {
    const labels = chosen.flatMap((m) =>
      Array.from({ length: count(m) }, () => ({
        name: m.shortName?.trim() || m.name,
        barcode: m.barcode!,
        price: withPrice ? `${formatCurrency(normalizePriceTiers(m.priceTiers)[0]?.price ?? (Number(m.defaultPrice) || 0))} / ${m.unit || 'قطعة'}` : null,
      }))
    );
    try {
      await printHtmlInIsolatedIframe(barcodeLabelsHtml(labels, size));
    } catch {
      toast.error('تعذر فتح الطباعة.');
    }
  };

  return (
    <Modal
      isOpen
      size="lg"
      closeOnBackdrop={false}
      onClose={onClose}
      title="ملصقات الباركود"
      description="اكتب عدد الملصقات لكل مادة ثم اطبعها. القارئ يكتب الرقم في البيع السريع وفاتورة الشراء والجرد."
      footer={
        <>
          <span className={`me-auto text-sm ${total > MAX_LABELS ? 'text-danger-ink' : 'text-ink-muted'}`}>
            {total > MAX_LABELS ? `الحد ${MAX_LABELS} ملصق في المرة` : `${total} ملصق`}
          </span>
          <Button variant="secondary" onClick={onClose}>
            إغلاق
          </Button>
          <Button icon={Printer} disabled={total === 0 || total > MAX_LABELS} onClick={() => void print()}>
            طباعة
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        {canEdit && missing.length > 0 && (
          <div className="flex flex-wrap items-center gap-3 rounded-control bg-surface-muted px-3 py-2 text-sm text-ink">
            <span className="flex-1 basis-56">
              مواد بلا باركود: <span className="font-bold tabular-nums">{missing.length}</span>. إن كان على المادة باركود من المصنع فاكتبه في بياناتها بدل إنشاء رقم.
            </span>
            <Button size="sm" variant="secondary" icon={Barcode} loading={saving} onClick={() => void assign()}>
              إنشاء أرقام لها
            </Button>
          </div>
        )}
        <div className="grid sm:grid-cols-2 gap-3 items-end">
          <Field label="الورق">
            {({ id }) => (
              <Select id={id} value={size} onChange={(e) => setSize(e.target.value as LabelSize)}>
                <option value="a4">ورقة A4 (‏3 × 8 ملصقات)</option>
                <option value="roll">طابعة ملصقات 50 × 30 مم</option>
              </Select>
            )}
          </Field>
          <label className="flex items-center gap-2 min-h-10 text-sm text-ink cursor-pointer">
            <input type="checkbox" className="h-4 w-4 accent-brand-primary" checked={withPrice} onChange={(e) => setWithPrice(e.target.checked)} />
            اطبع سعر البيع السريع
          </label>
        </div>
        <div className="relative">
          <Search className="w-4 h-4 absolute start-3 top-1/2 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
          <Input type="search" className="ps-9" aria-label="البحث في المواد" placeholder="ابحث بالاسم أو الكود أو الباركود" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        {shown.length === 0 ? (
          <EmptyState icon={Barcode} title="لا توجد مادة تطابق البحث." />
        ) : (
          <ul className="divide-y divide-border-subtle border border-border-subtle rounded-card">
            {shown.slice(0, 200).map((m) => {
              const id = normalizeMaterialId(m.id);
              const printable = !!m.barcode && code128Svg(m.barcode) !== null;
              return (
                <li key={id} className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
                  <div className="min-w-0 flex-1 basis-40">
                    <div className="font-bold text-sm text-ink">{m.name}</div>
                    <div className="text-xs text-ink-muted">
                      {!m.barcode ? 'بلا باركود' : printable ? <bdi className="font-mono">{m.barcode}</bdi> : 'في الباركود حروف لا تُطبع'}
                    </div>
                  </div>
                  <NumberInput
                    dir="ltr"
                    className="w-24 text-center"
                    min={0}
                    step={1}
                    disabled={!printable}
                    aria-label={`عدد ملصقات ${m.name}`}
                    placeholder="0"
                    value={copies[id] ?? ''}
                    onChange={(e) => setCopies((prev) => ({ ...prev, [id]: e.target.value }))}
                  />
                </li>
              );
            })}
          </ul>
        )}
        {shown.length > 200 && <p className="text-xs text-ink-muted">تظهر أول 200 مادة. استعمل البحث للوصول إلى غيرها.</p>}
      </div>
    </Modal>
  );
}
