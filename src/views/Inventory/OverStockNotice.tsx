import { useMemo } from 'react';
import { PackageX } from 'lucide-react';
import { EPS, formatQty, overStock, stockIn, type StockLine } from '../../config/inventory';
import { useInventory } from '../../context/InventoryContext';
import { useMaterials } from '../../context/MaterialsContext';

/** Lines asking for more than there is. Selling is still allowed; the balance goes below zero. */
export function OverStockNotice({
  lines,
  saved,
  warehouseId,
  className = '',
}: {
  lines: ReadonlyArray<StockLine>;
  saved?: ReadonlyArray<StockLine>;
  /** The document's warehouse; the main one when empty. */
  warehouseId?: string | null;
  className?: string;
}) {
  const { enabled, state, severalWarehouses, itemOf } = useInventory();
  const from = severalWarehouses ? warehouseId || state?.warehouses.find((w) => w.isDefault)?.id : null;
  const elsewhere = (id: string) => {
    const item = itemOf(id);
    return from && item ? item.qty - (item.byWarehouse[from] ?? 0) : 0;
  };
  const { masterMaterials } = useMaterials();
  const over = useMemo(
    () => {
      if (!enabled || !state) return [];
      return overStock(lines, saved ?? [], masterMaterials, stockIn(state.items, from));
    },
    [enabled, state, from, lines, saved, masterMaterials]
  );
  if (over.length === 0) return null;
  return (
    <div role="status" className={`flex items-start gap-2 rounded-control bg-warning-soft text-warning-ink px-3 py-2 text-sm ${className}`}>
      <PackageX className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
      <div>
        <p className="font-bold">الكمية أكبر من المتوفر في {severalWarehouses ? 'هذا المخزن' : 'المخزون'}. يمكنك المتابعة، وسيصير الرصيد سالباً.</p>
        <ul>
          {over.map((o) => (
            <li key={o.id}>
              {o.name}: المطلوب{' '}
              <span className="tabular-nums" dir="ltr">
                {formatQty(o.needed)}
              </span>
              ، والمتوفر{' '}
              <span className="tabular-nums" dir="ltr">
                {formatQty(o.available)}
              </span>{' '}
              {o.unit}
              {elsewhere(o.id) > EPS && (
                <>
                  . وفي المخازن الأخرى{' '}
                  <span className="tabular-nums" dir="ltr">
                    {formatQty(elsewhere(o.id))}
                  </span>
                </>
              )}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
