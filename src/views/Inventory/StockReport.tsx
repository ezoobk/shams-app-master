import { useEffect, useState } from 'react';
import { BarChart3, Download } from 'lucide-react';
import { fetchInventoryReport } from '../../api/inventoryApi';
import { Button } from '../../components/ui/Button';
import { StatCard } from '../../components/ui/Card';
import { EmptyState } from '../../components/ui/EmptyState';
import { Input, Select } from '../../components/ui/Field';
import { LoadingSkeleton } from '../../components/ui/LoadingSkeleton';
import { formatQty, roundQty, type InventoryReport } from '../../config/inventory';
import { downloadSheet } from '../../utils/excelSheet';
import { formatCurrency } from '../../utils/formatters';
import { localDateISO } from '../../utils/localDate';
import { getPresetDates } from '../Reports/reportUtils';

const IDLE_DAYS = [30, 60, 90, 180] as const;
const TH = 'px-3 py-2.5 text-center font-bold';
const TD = 'px-3 py-2.5 text-center tabular-nums whitespace-nowrap';

const percent = (profit: number, revenue: number): string => (revenue > 0 ? `${Math.round((profit / revenue) * 1000) / 10}%` : '—');

function Money({ value, signed = false }: { value: number; signed?: boolean }) {
  return (
    <bdi dir="ltr" className={signed ? (value < 0 ? 'text-danger-ink font-bold' : 'text-success-ink font-bold') : undefined}>
      {formatCurrency(value)}
    </bdi>
  );
}

/** Profit of what was sold, real against estimated cost of products, and what has not moved. */
export function StockReport() {
  const [range, setRange] = useState(() => ({ from: getPresetDates('this_month').startDate, to: localDateISO() }));
  const [report, setReport] = useState<InventoryReport | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [idleDays, setIdleDays] = useState<number>(90);
  const rangeProblem = !range.from || !range.to ? 'اختر التاريخين.' : range.from > range.to ? 'تاريخ البداية بعد تاريخ النهاية.' : null;

  useEffect(() => {
    if (rangeProblem) return;
    let latest = true;
    const load = async () => {
      const res = await fetchInventoryReport(range.from, range.to);
      if (!latest) return;
      if (res.success && res.data) {
        setReport(res.data);
        setError(null);
      } else setError(res.error || 'تعذر تحميل التقرير.');
    };
    void load();
    const onChange = (e: Event) => {
      if ((e as CustomEvent<string>).detail === 'inventory') void load();
    };
    window.addEventListener('shams-db-change', onChange);
    return () => {
      latest = false;
      window.removeEventListener('shams-db-change', onChange);
    };
  }, [range, rangeProblem]);

  const sold = report?.materials ?? [];
  const products = report?.products ?? [];
  const soldProducts = products.filter((p) => p.revenue !== null);
  const revenue = roundQty(sold.reduce((s, m) => s + m.revenue, 0) + soldProducts.reduce((s, p) => s + p.revenue!, 0));
  const cost = roundQty(sold.reduce((s, m) => s + m.cost, 0) + soldProducts.reduce((s, p) => s + p.actual, 0));
  const idle = (report?.idle ?? []).filter((i) => i.days >= idleDays);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-sm text-ink-muted">
          من
          <Input type="date" className="mt-1" value={range.from} onChange={(e) => setRange((r) => ({ ...r, from: e.target.value }))} />
        </label>
        <label className="text-sm text-ink-muted">
          إلى
          <Input type="date" className="mt-1" value={range.to} onChange={(e) => setRange((r) => ({ ...r, to: e.target.value }))} />
        </label>
        {rangeProblem && (
          <p role="alert" className="text-sm text-danger-ink pb-2">
            {rangeProblem}
          </p>
        )}
      </div>
      {error && (
        <p role="alert" className="rounded-control bg-danger-soft text-danger-ink px-3 py-2 text-sm">
          {error}
        </p>
      )}
      {!report ? (
        !error && <LoadingSkeleton />
      ) : (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <StatCard label="المبيعات" value={<Money value={revenue} />} note="بعد الخصم، لما تُعرف تكلفته" />
            <StatCard label="تكلفتها" value={<Money value={cost} />} />
            <StatCard label="الربح" value={<Money value={roundQty(revenue - cost)} />} note={percent(revenue - cost, revenue)} />
            <StatCard label="مبيعات بلا تكلفة معروفة" value={<Money value={report.uncosted} />} note="بنود حرة أو مواد غير متابَعة، ليست في الربح" />
          </div>

          <Section
            title="ربح المواد المباعة"
            empty="لم تُبع مواد متابَعة في هذه الفترة."
            count={sold.length}
            onExport={() =>
              downloadSheet(
                `ربح المواد ${range.from} ${range.to}`,
                ['المادة', 'الكمية', 'الوحدة', 'المبيعات', 'التكلفة', 'الربح'],
                sold.map((m) => [m.name, m.qty, m.unit, m.revenue, m.cost, roundQty(m.revenue - m.cost)])
              )
            }
            head={
              <>
                <th className="px-3 py-2.5 text-start font-bold">المادة</th>
                <th className={TH}>الكمية</th>
                <th className={TH}>المبيعات</th>
                <th className={TH}>التكلفة</th>
                <th className={TH}>الربح</th>
                <th className={TH}>النسبة</th>
              </>
            }
          >
            {sold.map((m) => (
              <tr key={m.id}>
                <td className="px-3 py-2.5 font-bold text-ink">{m.name}</td>
                <td className={TD}>
                  <bdi>{formatQty(m.qty)}</bdi> <span className="text-xs text-ink-muted">{m.unit}</span>
                </td>
                <td className={TD}><Money value={m.revenue} /></td>
                <td className={TD}><Money value={m.cost} /></td>
                <td className={TD}><Money value={roundQty(m.revenue - m.cost)} signed /></td>
                <td className={TD}><bdi dir="ltr">{percent(m.revenue - m.cost, m.revenue)}</bdi></td>
              </tr>
            ))}
          </Section>

          <Section
            title="تكلفة المنتجات: الفعلية والمقدرة"
            hint="المواد المصروفة بتكلفتها في المخزون، وما لم يُصرف (كالأجور) بسعر التقدير."
            empty="لم تُصرف مواد لمنتجات ولم تُبع منتجات في هذه الفترة."
            count={products.length}
            onExport={() =>
              downloadSheet(
                `تكلفة المنتجات ${range.from} ${range.to}`,
                ['الرقم', 'المنتج', 'المقدرة', 'الفعلية', 'الفرق', 'سعر البيع', 'الربح', 'الفاتورة'],
                products.map((p) => [
                  p.serial, p.name, p.estimated, p.actual, roundQty(p.actual - p.estimated), p.revenue ?? '', p.revenue === null ? '' : roundQty(p.revenue - p.actual), p.invoiceId ?? '',
                ])
              )
            }
            head={
              <>
                <th className="px-3 py-2.5 text-start font-bold">المنتج</th>
                <th className={TH}>المقدرة</th>
                <th className={TH}>الفعلية</th>
                <th className={TH}>الفرق</th>
                <th className={TH}>سعر البيع</th>
                <th className={TH}>الربح</th>
              </>
            }
          >
            {products.map((p) => {
              const over = roundQty(p.actual - p.estimated);
              return (
                <tr key={p.serial}>
                  <td className="px-3 py-2.5">
                    <span className="font-bold text-ink">{p.name || p.serial}</span>
                    <bdi className="block text-xs text-ink-muted" dir="ltr">
                      {p.serial}
                    </bdi>
                  </td>
                  <td className={TD}><Money value={p.estimated} /></td>
                  <td className={TD}><Money value={p.actual} /></td>
                  <td className={`${TD} ${over > 0 ? 'text-danger-ink font-bold' : ''}`}>
                    <bdi dir="ltr">
                      {over > 0 ? '+' : ''}
                      {formatCurrency(over)}
                    </bdi>
                  </td>
                  <td className={TD}>{p.revenue === null ? <span className="text-ink-muted">لم يُبع في الفترة</span> : <Money value={p.revenue} />}</td>
                  <td className={TD}>{p.revenue === null ? '—' : <Money value={roundQty(p.revenue - p.actual)} signed />}</td>
                </tr>
              );
            })}
          </Section>

          <Section
            title="مواد راكدة"
            hint="لم يخرج منها شيء، وهي حالها الآن لا في الفترة."
            empty="لا توجد مواد راكدة."
            count={idle.length}
            controls={
              <Select className="w-40" aria-label="مدة الركود" value={idleDays} onChange={(e) => setIdleDays(Number(e.target.value))}>
                {IDLE_DAYS.map((d) => (
                  <option key={d} value={d}>
                    منذ {d} يوماً أو أكثر
                  </option>
                ))}
              </Select>
            }
            onExport={() =>
              downloadSheet(
                'مواد راكدة',
                ['المادة', 'الرصيد', 'الوحدة', 'القيمة', 'آخر خروج', 'الأيام'],
                idle.map((i) => [i.name, i.qty, i.unit, i.value, i.lastOut ?? '', i.days])
              )
            }
            head={
              <>
                <th className="px-3 py-2.5 text-start font-bold">المادة</th>
                <th className={TH}>الرصيد</th>
                <th className={TH}>القيمة</th>
                <th className={TH}>آخر خروج</th>
                <th className={TH}>الأيام</th>
              </>
            }
          >
            {idle.map((i) => (
              <tr key={i.id}>
                <td className="px-3 py-2.5 font-bold text-ink">{i.name}</td>
                <td className={TD}>
                  <bdi>{formatQty(i.qty)}</bdi> <span className="text-xs text-ink-muted">{i.unit}</span>
                </td>
                <td className={TD}><Money value={i.value} /></td>
                <td className={TD}>{i.lastOut ? <bdi dir="ltr">{i.lastOut}</bdi> : 'لم يخرج منها شيء'}</td>
                <td className={TD}>{i.days}</td>
              </tr>
            ))}
          </Section>
        </>
      )}
    </div>
  );
}

function Section({
  title,
  hint,
  empty,
  count,
  head,
  controls,
  onExport,
  children,
}: {
  title: string;
  hint?: string;
  empty: string;
  count: number;
  head: React.ReactNode;
  controls?: React.ReactNode;
  onExport: () => void;
  children: React.ReactNode;
}) {
  return (
    <section aria-label={title} className="space-y-2">
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="font-bold text-ink">{title}</h2>
          {hint && <p className="text-xs text-ink-muted mt-0.5">{hint}</p>}
        </div>
        <div className="flex items-center gap-2">
          {controls}
          {count > 0 && (
            <Button variant="secondary" size="sm" icon={Download} onClick={onExport}>
              Excel
            </Button>
          )}
        </div>
      </div>
      {count === 0 ? (
        <EmptyState icon={BarChart3} title={empty} />
      ) : (
        <div className="overflow-x-auto border border-border-subtle rounded-card bg-surface-card">
          <table className="w-full text-sm">
            <thead className="bg-surface-muted text-ink-muted">
              <tr>{head}</tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">{children}</tbody>
          </table>
        </div>
      )}
    </section>
  );
}
