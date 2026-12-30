import React, { useRef, useState } from 'react';
import { Link2, Package, Plus, ScanBarcode, ShoppingBag, Trash2, Unlink } from 'lucide-react';
import { Input, Select } from '../../../components/ui/Field';
import { Button, IconButton } from '../../../components/ui/Button';
import { formatCurrency } from '../../../utils/formatters';
import { normalizeMaterialId } from '../../../config/compositeMaterials';
import { isLinkedLine, materialNamed, materialUnits, purchasableMaterials, sameUnit, type LastPurchase } from '../../../config/materialDetails';
import type { MasterMaterial, PurchaseItem } from '../../../types';
import { PurchaseMaterialModal } from './PurchaseMaterialModal';

export interface PurchaseInvoiceItemsTableProps {
  items: PurchaseItem[];
  masterMaterials: MasterMaterial[];
  hasAttachments: boolean;
  onAddItem: () => void;
  onRemoveItem: (index: number) => void;
  onItemChange: (index: number, field: 'itemName' | 'unit' | 'qty' | 'unitPrice', val: string | number) => void;
  /** The user left the name of a line. */
  onItemNameDone: (index: number) => void;
  onLinkItem: (index: number, material: MasterMaterial) => void;
  onUnlinkItem: (index: number) => void;
  onItemUnit: (index: number, unit: string, material: MasterMaterial) => void;
  /** Given when stock is on: marks an expense line as part of the materials' cost. */
  onToggleCost?: (index: number, toCost: boolean) => void;
  onCreateMaterial: (index: number) => Promise<boolean>;
  /** A code from a barcode reader; false when no material has it. */
  onScan: (code: string) => boolean;
  lastPurchases: ReadonlyMap<string, LastPurchase>;
  canCreateMaterials: boolean;
}

export const PurchaseInvoiceItemsTable: React.FC<PurchaseInvoiceItemsTableProps> = ({
  items,
  masterMaterials,
  hasAttachments,
  onAddItem,
  onRemoveItem,
  onItemChange,
  onItemNameDone,
  onLinkItem,
  onUnlinkItem,
  onItemUnit,
  onToggleCost,
  onCreateMaterial,
  onScan,
  lastPurchases,
  canCreateMaterials,
}) => {
  const [linkingIdx, setLinkingIdx] = useState<number | null>(null);
  const nameOnFocus = useRef('');
  const offered = purchasableMaterials(masterMaterials);
  const hasMaterials = items.some(isLinkedLine);
  /** The linked material when it can be bought in more than one unit. */
  const unitsOf = (item: PurchaseItem): MasterMaterial | undefined => {
    if (!isLinkedLine(item)) return undefined;
    const id = normalizeMaterialId(item.materialId);
    const material = masterMaterials.find((m) => normalizeMaterialId(m.id) === id);
    return material?.altUnits?.length ? material : undefined;
  };

  return (
    <section className="space-y-2">
      <div className="flex justify-between items-start flex-wrap gap-2">
        <div>
          <h3 className="font-bold text-ink text-sm flex flex-wrap items-center gap-2">
            <ShoppingBag className="w-4 h-4 text-brand-ink" aria-hidden="true" />
            بنود ومواد الفاتورة
            {hasAttachments && (
              <span className="text-xs font-normal text-ink-muted">(اختياري في حال وجود صورة الفاتورة)</span>
            )}
          </h3>
          <p className="text-xs text-ink-muted mt-0.5">
            اختر مادة مسجلة ليرتبط بها البند، أو اكتب أي بند آخر فيُحتسب مصروفاً.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {offered.some((m) => m.barcode || m.code) && <ScanBox onScan={onScan} />}
          <Button variant="soft" size="sm" icon={Plus} onClick={onAddItem}>
            إضافة بند جديد
          </Button>
        </div>
      </div>

      <div className="relative overflow-x-auto border border-border-subtle rounded-card bg-surface-card">
        <table className="w-full text-start text-sm min-w-[40rem]">
          <thead className="bg-surface-muted text-ink-muted border-b border-border-subtle text-xs">
            <tr>
              <th className="p-2 w-8 text-center">#</th>
              <th className="p-2 text-start">اسم البند / المادة</th>
              <th className="p-2 w-24 text-center">الوحدة</th>
              <th className="p-2 w-20 text-center">الكمية</th>
              <th className="p-2 w-28 text-center">سعر الوحدة</th>
              <th className="p-2 w-28 text-center">الإجمالي</th>
              <th className="p-2 w-11 text-center">
                <span className="sr-only">حذف</span>
              </th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle">
            {items.map((item, idx) => (
              <tr key={item.id} className="hover:bg-surface-muted/50">
                <td className="p-1.5 text-center text-ink-muted font-mono text-xs">{idx + 1}</td>
                <td className="p-1.5">
                  <Input
                    type="text"
                    list={`mats-list-${idx}`}
                    aria-label={`اسم البند ${idx + 1}`}
                    placeholder="مثال: حديد زاوية 40x40"
                    className={`font-semibold ${isLinkedLine(item) ? 'bg-surface-muted' : ''}`}
                    value={item.itemName}
                    readOnly={isLinkedLine(item)}
                    onChange={(e) => onItemChange(idx, 'itemName', e.target.value)}
                    onFocus={(e) => (nameOnFocus.current = e.target.value)}
                    onBlur={(e) => e.target.value !== nameOnFocus.current && onItemNameDone(idx)}
                  />
                  <datalist id={`mats-list-${idx}`}>
                    {offered.map((m, mIdx) => (
                      <option key={m.id || mIdx} value={m.name} />
                    ))}
                  </datalist>
                  <LineLink
                    item={item}
                    idx={idx}
                    suggested={isLinkedLine(item) ? null : materialNamed(item.itemName, masterMaterials)}
                    onChoose={() => setLinkingIdx(idx)}
                    onLink={(m) => onLinkItem(idx, m)}
                    onUnlink={() => onUnlinkItem(idx)}
                    onToggleCost={onToggleCost && (hasMaterials || item.toCost) ? (on) => onToggleCost(idx, on) : undefined}
                  />
                </td>
                <td className="p-1.5">
                  <LineUnit item={item} idx={idx} material={unitsOf(item)} onChange={onItemUnit}>
                    <Input
                      type="text"
                      aria-label={`وحدة البند ${idx + 1}`}
                      placeholder="قطعة"
                      className={`text-center px-1! ${isLinkedLine(item) ? 'bg-surface-muted' : ''}`}
                      value={item.unit}
                      readOnly={isLinkedLine(item)}
                      onChange={(e) => onItemChange(idx, 'unit', e.target.value)}
                    />
                  </LineUnit>
                </td>
                <td className="p-1.5">
                  <Input
                    type="number"
                    min="0"
                    step="any"
                    aria-label={`كمية البند ${idx + 1}`}
                    className="text-center px-1!"
                    value={item.qty}
                    onChange={(e) => onItemChange(idx, 'qty', e.target.value)}
                  />
                </td>
                <td className="p-1.5">
                  <Input
                    type="number"
                    min="0"
                    step="any"
                    aria-label={`سعر وحدة البند ${idx + 1}`}
                    className="text-center font-mono px-1!"
                    value={item.unitPrice}
                    onChange={(e) => onItemChange(idx, 'unitPrice', e.target.value)}
                  />
                </td>
                <td className="p-1.5 text-center font-mono font-bold text-ink tabular-nums">
                  {formatCurrency(item.totalPrice)}
                </td>
                <td className="p-1.5 text-center">
                  <IconButton
                    icon={Trash2}
                    label={`حذف البند ${idx + 1}`}
                    title="حذف البند"
                    variant="ghost"
                    className="text-danger-ink"
                    onClick={() => onRemoveItem(idx)}
                  />
                </td>
              </tr>
            ))}
            {items.length === 0 && (
              <tr>
                <td colSpan={7} className="p-4 text-center text-xs text-ink-muted">
                  لم يتم إدراج أي بنود. يمكنك الضغط على &quot;إضافة بند جديد&quot; أو حفظ الفاتورة بالصورة فقط كمسودة.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {linkingIdx !== null && items[linkingIdx] && (
        <PurchaseMaterialModal
          item={items[linkingIdx]}
          materials={masterMaterials}
          lastPurchases={lastPurchases}
          canCreate={canCreateMaterials}
          onPick={(m) => {
            onLinkItem(linkingIdx, m);
            setLinkingIdx(null);
          }}
          onCreate={async () => {
            const done = await onCreateMaterial(linkingIdx);
            if (done) setLinkingIdx(null);
            return done;
          }}
          onClose={() => setLinkingIdx(null)}
        />
      )}
    </section>
  );
};

/** Where a barcode reader types: every code adds its material, or one more of it. */
function ScanBox({ onScan }: { onScan: (code: string) => boolean }) {
  const [code, setCode] = useState('');
  const [missing, setMissing] = useState('');
  return (
    <div className="relative">
      <ScanBarcode className="w-4 h-4 absolute start-3 top-1/2 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
      <Input
        type="text"
        dir="ltr"
        className="ps-9 w-52 text-start"
        aria-label="امسح باركود المادة أو اكتب كودها"
        title={missing ? `لا توجد مادة بالكود ${missing}` : undefined}
        placeholder="امسح الباركود"
        invalid={!!missing}
        value={code}
        onChange={(e) => {
          setCode(e.target.value);
          setMissing('');
        }}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return;
          e.preventDefault();
          if (!code.trim()) return;
          if (!onScan(code)) setMissing(code.trim());
          setCode('');
        }}
      />
      {missing && (
        <span role="alert" className="absolute top-full start-0 z-10 whitespace-nowrap rounded-control bg-danger-soft text-danger-ink px-2 py-0.5 text-xs">
          لا توجد مادة بالكود <bdi>{missing}</bdi>
        </span>
      )}
    </div>
  );
}

/** A choice between the material's units, or the plain field when there is only one. */
function LineUnit({
  item,
  idx,
  material,
  onChange,
  children,
}: {
  item: PurchaseItem;
  idx: number;
  material?: MasterMaterial;
  onChange: PurchaseInvoiceItemsTableProps['onItemUnit'];
  children: React.ReactNode;
}) {
  if (!material) return <>{children}</>;
  const units = materialUnits(material);
  const current = units.find((u) => sameUnit(u, item.unit));
  return (
    <Select
      aria-label={`وحدة البند ${idx + 1}`}
      className="px-1!"
      value={current ?? item.unit}
      onChange={(e) => onChange(idx, e.target.value, material)}
    >
      {current === undefined && <option value={item.unit}>{item.unit}</option>}
      {units.map((u) => (
        <option key={u} value={u}>
          {u}
        </option>
      ))}
    </Select>
  );
}

const LINK_BUTTON =
  'inline-flex items-center gap-1 min-h-7 font-bold text-brand-ink hover:underline rounded-control focus-visible:outline-2 focus-visible:outline-brand-primary';

/** Under a line's name: the material it buys, or that it is an expense and how to link it. */
function LineLink({
  item,
  idx,
  suggested,
  onChoose,
  onLink,
  onUnlink,
  onToggleCost,
}: {
  item: PurchaseItem;
  idx: number;
  suggested: MasterMaterial | null;
  onChoose: () => void;
  onLink: (material: MasterMaterial) => void;
  onUnlink: () => void;
  onToggleCost?: (on: boolean) => void;
}) {
  if (!item.itemName.trim()) return null;
  return (
    <div className="flex flex-wrap items-center gap-x-3 px-1 pt-1 text-xs">
      {isLinkedLine(item) ? (
        <>
          <span className="inline-flex items-center gap-1 text-success-ink font-bold">
            <Package className="w-3.5 h-3.5" aria-hidden="true" />
            مادة
          </span>
          <button type="button" className={LINK_BUTTON} onClick={onUnlink} aria-label={`فك ربط البند ${idx + 1} واحتسابه مصروفاً`}>
            <Unlink className="w-3.5 h-3.5" aria-hidden="true" />
            احتسبه مصروفاً
          </button>
        </>
      ) : (
        <>
          <span className="text-ink-muted">مصروف</span>
          {suggested ? (
            <button type="button" className={LINK_BUTTON} onClick={() => onLink(suggested)} aria-label={`ربط البند ${idx + 1} بالمادة ${suggested.name}`}>
              <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
              اربط بمادة «{suggested.name}» ({suggested.unit})
            </button>
          ) : (
            <button type="button" className={LINK_BUTTON} onClick={onChoose} aria-label={`ربط البند ${idx + 1} بمادة`}>
              <Link2 className="w-3.5 h-3.5" aria-hidden="true" />
              اربط بمادة
            </button>
          )}
          {onToggleCost && (
            <label className="inline-flex items-center gap-1.5 min-h-7 cursor-pointer text-ink" title="للنقل والتحميل المكتوبين في فاتورة المورد">
              <input
                type="checkbox"
                className="h-4 w-4 accent-brand-primary"
                checked={!!item.toCost}
                onChange={(e) => onToggleCost(e.target.checked)}
                aria-label={`توزيع البند ${idx + 1} على تكلفة المواد`}
              />
              وزّعه على تكلفة المواد
            </label>
          )}
        </>
      )}
    </div>
  );
}
