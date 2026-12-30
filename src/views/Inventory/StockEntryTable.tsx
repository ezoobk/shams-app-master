import { useMemo, useRef, useState } from 'react';
import { Search } from 'lucide-react';
import { Input, NumberInput } from '../../components/ui/Field';
import { Pagination } from '../../components/ui/Pagination';
import { materialByCode } from '../../config/barcode';
import { formatQty, roundQty } from '../../config/inventory';
import { normalizeSearchText } from '../../utils/searchText';

export interface StockEntryRow {
  id: string;
  name: string;
  unit: string;
  code?: string | null;
  barcode?: string | null;
  /** On hand now; shown when given. */
  onHand?: number;
}

export interface StockEntry {
  qty: string;
  cost: string;
}

export type StockEntries = Record<string, StockEntry>;

interface Props {
  rows: StockEntryRow[];
  entries: StockEntries;
  onChange: (id: string, patch: Partial<StockEntry>) => void;
  qtyLabel: string;
  /** Shown beside the quantity: a cost column, what the count changes, or nothing. */
  costLabel?: string;
  /** 'set': the entry replaces what is on hand; 'add': it is added to it; 'take': it leaves it. */
  mode?: 'set' | 'add' | 'take';
  /** Ticks for materials to follow (activation only). */
  skipped?: ReadonlySet<string>;
  onToggle?: (id: string) => void;
}

const PAGE = 50;

/** Materials with a quantity to fill in; used for the first count, later counts and adjustments. */
export function StockEntryTable({ rows, entries, onChange, qtyLabel, costLabel, mode = 'set', skipped, onToggle }: Props) {
  const [query, setQuery] = useState('');
  const [page, setPage] = useState(1);
  const search = useRef<HTMLInputElement>(null);
  const list = useRef<HTMLUListElement>(null);
  const found = useMemo(() => {
    const words = normalizeSearchText(query).split(' ').filter(Boolean);
    return rows.filter((r) => {
      const text = normalizeSearchText(`${r.name} ${r.code ?? ''} ${r.barcode ?? ''}`);
      return words.every((w) => text.includes(w));
    });
  }, [rows, query]);
  const pages = Math.max(1, Math.ceil(found.length / PAGE));
  const current = Math.min(page, pages);

  return (
    <div className="space-y-3">
      <div className="relative">
        <Search className="w-4 h-4 absolute start-3 top-1/2 -translate-y-1/2 text-ink-muted" aria-hidden="true" />
        <Input
          ref={search}
          type="search"
          className="ps-9"
          aria-label="البحث في المواد"
          placeholder="ابحث بالاسم أو الكود، أو امسح الباركود"
          value={query}
          onKeyDown={(e) => {
            if (e.key !== 'Enter') return;
            e.preventDefault();
            // A scanner types the code and presses Enter: go to the quantity of that material.
            const hit = materialByCode(query, rows) ?? (found.length === 1 ? found[0] : null);
            const field = hit && [...(list.current?.querySelectorAll<HTMLInputElement>('input[data-qty]') ?? [])].find((el) => el.dataset.qty === hit.id);
            field?.focus();
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            setPage(1);
          }}
        />
      </div>
      <ul ref={list} className="divide-y divide-border-subtle border border-border-subtle rounded-card">
        {found.slice((current - 1) * PAGE, current * PAGE).map((row) => {
          const entry = entries[row.id] ?? { qty: '', cost: '' };
          const off = skipped?.has(row.id) ?? false;
          const typed = entry.qty.trim() !== '';
          const after = mode === 'set' ? Number(entry.qty) : roundQty((row.onHand ?? 0) + (mode === 'take' ? -1 : 1) * Number(entry.qty));
          const diff = mode === 'set' ? roundQty(Number(entry.qty) - (row.onHand ?? 0)) : (mode === 'take' ? -1 : 1) * Number(entry.qty);
          return (
            <li key={row.id} className={`px-3 py-2.5 flex flex-wrap items-center gap-x-3 gap-y-2 ${off ? 'opacity-60' : ''}`}>
              <div className="flex items-center gap-2 min-w-0 basis-full sm:basis-0 sm:flex-1">
                {onToggle && (
                  <input
                    type="checkbox"
                    className="h-4 w-4 shrink-0 accent-brand-primary"
                    aria-label={`متابعة ${row.name} في المخزون`}
                    checked={!off}
                    onChange={() => onToggle(row.id)}
                  />
                )}
                <div className="min-w-0">
                  <div className="font-bold text-sm text-ink break-words">{row.name}</div>
                  <div className="text-xs text-ink-muted">
                    {row.unit}
                    {row.onHand !== undefined && (
                      <>
                        {' · '}الرصيد الآن{' '}
                        <span className="tabular-nums" dir="ltr">
                          {formatQty(row.onHand)}
                        </span>
                      </>
                    )}
                    {row.onHand !== undefined && typed && diff !== 0 && Number.isFinite(diff) && (
                      <span className={mode === 'take' ? (after < 0 ? 'text-danger-ink' : 'text-ink') : diff < 0 ? 'text-danger-ink' : 'text-success-ink'}>
                        {' · '}
                        {mode === 'set' ? 'الفرق' : mode === 'take' ? 'يبقى' : 'يصبح'}{' '}
                        <span className="tabular-nums" dir="ltr">
                          {mode === 'set' ? `${diff > 0 ? '+' : ''}${formatQty(diff)}` : formatQty(after)}
                        </span>
                      </span>
                    )}
                  </div>
                </div>
              </div>
              <label className="flex items-center gap-2 text-xs text-ink-muted">
                {qtyLabel}
                <NumberInput
                  dir="ltr"
                  className="w-28 text-center"
                  step="any"
                  min={mode === 'add' ? undefined : 0}
                  disabled={off}
                  data-qty={row.id}
                  onKeyDown={(e) => {
                    if (e.key !== 'Enter') return;
                    e.preventDefault();
                    setQuery('');
                    search.current?.focus();
                  }}
                  aria-label={`${qtyLabel}: ${row.name}`}
                  value={entry.qty}
                  onChange={(e) => onChange(row.id, { qty: e.target.value })}
                />
              </label>
              {costLabel && (
                <label className="flex items-center gap-2 text-xs text-ink-muted">
                  {costLabel}
                  <NumberInput
                    dir="ltr"
                    className="w-28 text-center"
                    step="any"
                    min={0}
                    disabled={off}
                    aria-label={`${costLabel}: ${row.name}`}
                    value={entry.cost}
                    onChange={(e) => onChange(row.id, { cost: e.target.value })}
                  />
                </label>
              )}
            </li>
          );
        })}
        {found.length === 0 && <li className="p-6 text-center text-sm text-ink-muted">لا توجد مادة تطابق البحث.</li>}
      </ul>
      <Pagination currentPage={current} totalPages={pages} onPageChange={setPage} />
    </div>
  );
}

/** Lines the user filled in. `keepEmpty`: an empty quantity counts as zero. */
export function filledLines(
  rows: ReadonlyArray<StockEntryRow>,
  entries: StockEntries,
  opts: { keepEmpty?: boolean; skipped?: ReadonlySet<string> } = {}
): Array<{ materialId: string; qty: number; unitCost?: number }> {
  return rows.flatMap((r) => {
    if (opts.skipped?.has(r.id)) return [];
    const entry = entries[r.id];
    const typed = !!entry && entry.qty.trim() !== '' && Number.isFinite(Number(entry.qty));
    if (!typed && !opts.keepEmpty) return [];
    const cost = entry?.cost.trim() ? Number(entry.cost) : NaN;
    return [{ materialId: r.id, qty: typed ? Number(entry.qty) : 0, ...(Number.isFinite(cost) && cost > 0 ? { unitCost: cost } : {}) }];
  });
}
