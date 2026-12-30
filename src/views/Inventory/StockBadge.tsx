import { Badge } from '../../components/ui/Badge';
import { formatQty, stockLevel, type StockItem } from '../../config/inventory';

const LEVELS = {
  negative: { tone: 'danger', label: 'رصيد سالب' },
  out: { tone: 'danger', label: 'نافد' },
  low: { tone: 'warning', label: 'وصل حد الطلب' },
  ok: null,
} as const;

/** The state of a balance in words; nothing when there is enough. */
export function StockLevelBadge({ item }: { item: Pick<StockItem, 'qty' | 'reorderLevel'> }) {
  const level = LEVELS[stockLevel(item)];
  return level ? <Badge tone={level.tone}>{level.label}</Badge> : null;
}

/** «متوفر 12 متر» / «نافد» beside a material being sold or used. Nothing when stock does not follow it. */
export function AvailableNote({ available, unit, className = '' }: { available: number | null; unit?: string | null; className?: string }) {
  if (available === null) return null;
  return available > 0 ? (
    <span className={`text-ink-muted ${className}`}>
      متوفر <span className="tabular-nums" dir="ltr">{formatQty(available)}</span> {unit ?? ''}
    </span>
  ) : (
    <span className={`text-danger-ink ${className}`}>
      نافد
      {available < 0 && (
        <>
          {' '}
          (<span className="tabular-nums" dir="ltr">{formatQty(available)}</span>)
        </>
      )}
    </span>
  );
}
