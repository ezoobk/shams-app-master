import { useMemo } from 'react';
import { PackageX } from 'lucide-react';
import { formatQty, overStock, type StockLine } from '../../config/inventory';
import { useInventory } from '../../context/InventoryContext';
import { useMaterials } from '../../context/MaterialsContext';

/** Lines asking for more than there is. Selling is still allowed; the balance goes below zero. */
export function OverStockNotice({ lines, saved, className = '' }: { lines: ReadonlyArray<StockLine>; saved?: ReadonlyArray<StockLine>; className?: string }) {
  const { enabled, state } = useInventory();
  const { masterMaterials } = useMaterials();
  const over = useMemo(
    () => (enabled && state ? overStock(lines, saved ?? [], masterMaterials, state.items) : []),
    [enabled, state, lines, saved, masterMaterials]
  );
  if (over.length === 0) return null;
  return (
    <div role="status" className={`flex items-start gap-2 rounded-control bg-warning-soft text-warning-ink px-3 py-2 text-sm ${className}`}>
      <PackageX className="w-4 h-4 mt-0.5 shrink-0" aria-hidden="true" />
      <div>
        <p className="font-bold">الكمية أكبر من المتوفر في المخزون. يمكنك المتابعة، وسيصير الرصيد سالباً.</p>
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
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
