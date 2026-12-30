import { useMemo, useState } from 'react';
import { Package, Plus, Search } from 'lucide-react';
import { Modal } from '../../../components/ui/Modal';
import { Button } from '../../../components/ui/Button';
import { Input } from '../../../components/ui/Field';
import type { LastPurchase } from '../../../config/materialDetails';
import { purchasableMaterials } from '../../../config/materialDetails';
import { normalizeMaterialId } from '../../../config/compositeMaterials';
import type { MasterMaterial, PurchaseItem } from '../../../types';
import { formatCurrency } from '../../../utils/formatters';
import { normalizeSearchText } from '../../../utils/searchText';

const SHOWN = 50;

interface PurchaseMaterialModalProps {
  item: PurchaseItem;
  materials: MasterMaterial[];
  lastPurchases: ReadonlyMap<string, LastPurchase>;
  canCreate: boolean;
  onPick: (material: MasterMaterial) => void;
  /** Adds the line's name, unit and price as a new material and links it. */
  onCreate: () => Promise<boolean>;
  onClose: () => void;
}

/** Chooses the material a purchase line buys, or adds it to the materials list. */
export function PurchaseMaterialModal({ item, materials, lastPurchases, canCreate, onPick, onCreate, onClose }: PurchaseMaterialModalProps) {
  const name = item.itemName.trim();
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);

  const available = useMemo(() => purchasableMaterials(materials), [materials]);
  const results = useMemo(() => {
    const words = normalizeSearchText(query).split(' ').filter(Boolean);
    return available.filter((m) => {
      const text = normalizeSearchText([m.name, m.shortName, m.code, m.barcode].filter(Boolean).join(' '));
      return words.every((w) => text.includes(w));
    });
  }, [available, query]);

  return (
    <Modal
      isOpen
      onClose={onClose}
      title={name ? `ربط «${name}» بمادة` : 'ربط البند بمادة'}
      description="يأخذ البند اسم المادة ووحدتها. راجع الكمية إن كانت مكتوبة بوحدة أخرى."
      footer={
        <Button variant="secondary" onClick={onClose}>
          إلغاء
        </Button>
      }
    >
      <div className="space-y-3">
        <div className="relative">
          <Search className="w-4 h-4 absolute start-3 top-1/2 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
          <Input
            data-autofocus
            type="search"
            className="ps-9"
            aria-label="البحث في المواد"
            placeholder="الاسم أو الكود أو الباركود"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
        </div>
        <ul className="max-h-72 overflow-y-auto divide-y divide-border-subtle border border-border-subtle rounded-control">
          {results.slice(0, SHOWN).map((m) => {
            const last = lastPurchases.get(normalizeMaterialId(m.id));
            return (
              <li key={m.id}>
                <button
                  type="button"
                  onClick={() => onPick(m)}
                  className="w-full flex items-center justify-between gap-3 px-3 py-2.5 text-start hover:bg-surface-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand-primary"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <Package className="w-4 h-4 text-ink-muted shrink-0" aria-hidden="true" />
                    <span className="min-w-0">
                      <span className="block font-bold text-ink text-sm break-words">{m.name}</span>
                      <span className="block text-xs text-ink-muted">{[m.code, m.unit].filter(Boolean).join(' · ')}</span>
                    </span>
                  </span>
                  {last && (
                    <span className="text-xs text-ink-muted shrink-0 text-end">
                      آخر شراء
                      <span className="block font-bold text-ink tabular-nums" dir="ltr">
                        {formatCurrency(last.price)}
                      </span>
                    </span>
                  )}
                </button>
              </li>
            );
          })}
          {results.length === 0 && <li className="p-4 text-center text-sm text-ink-muted">لا توجد مادة بهذا الاسم.</li>}
        </ul>
        {results.length > SHOWN && <p className="text-xs text-ink-muted">تظهر أول {SHOWN} مادة. اكتب جزءاً من الاسم لتصل إلى غيرها.</p>}
        {canCreate && name && (
          <Button
            variant="soft"
            icon={Plus}
            loading={creating}
            className="w-full"
            onClick={async () => {
              setCreating(true);
              if (!(await onCreate())) setCreating(false);
            }}
          >
            إضافة «{name}» كمادة جديدة
          </Button>
        )}
      </div>
    </Modal>
  );
}
