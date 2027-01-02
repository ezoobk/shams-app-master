import React, { useState } from 'react';
import type { LucideIcon } from 'lucide-react';
import { BarChart3, Table2 } from 'lucide-react';
import { formatCurrency } from '../../utils/formatters';
import type { MonthlySeriesPoint } from './reportUtils';
import { Card } from '../../components/ui/Card';
import { Badge, type BadgeTone } from '../../components/ui/Badge';
import { FLOW_COLORS } from './chartPalette';

type ColorTheme = 'blue' | 'emerald' | 'amber' | 'rose' | 'indigo' | 'purple' | 'slate' | 'teal';

/** The old colour themes collapse onto the Duha tones: status where the KPI means good/warning/bad, brand otherwise. */
const THEME_TONE: Record<ColorTheme, BadgeTone> = {
  blue: 'brand',
  indigo: 'brand',
  purple: 'brand',
  teal: 'info',
  slate: 'neutral',
  emerald: 'success',
  amber: 'warning',
  rose: 'danger',
};

const ICON_TONE: Record<BadgeTone, string> = {
  brand: 'bg-brand-soft text-brand-ink',
  info: 'bg-info-soft text-info-ink',
  neutral: 'bg-surface-muted text-ink-muted',
  success: 'bg-success-soft text-success-ink',
  warning: 'bg-warning-soft text-warning-ink',
  danger: 'bg-danger-soft text-danger-ink',
};

interface KpiCardProps {
  title: string;
  value: string;
  subtitle?: string;
  badgeText?: string;
  icon: LucideIcon;
  theme?: ColorTheme;
}

export const KpiCard: React.FC<KpiCardProps> = ({ title, value, subtitle, badgeText, icon: Icon, theme = 'blue' }) => {
  const tone = THEME_TONE[theme];
  return (
    <Card className="!p-4">
      <div className="mb-2 flex items-center justify-between gap-2">
        <div className="min-w-0 truncate text-xs font-semibold text-ink-muted">{title}</div>
        <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-control ${ICON_TONE[tone]}`}>
          <Icon className="h-4 w-4" aria-hidden />
        </span>
      </div>
      <div className="whitespace-nowrap text-xl font-black tracking-tight text-ink tabular-nums sm:text-2xl">
        {value}
      </div>
      {(subtitle || badgeText) && (
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-border-subtle pt-2.5">
          {subtitle && <span className="text-[11px] text-ink-muted">{subtitle}</span>}
          {badgeText && <Badge tone={tone}>{badgeText}</Badge>}
        </div>
      )}
    </Card>
  );
};

export const EmptyReportState: React.FC<{ message?: string }> = ({
  message = 'لا توجد بيانات كافية لعرض هذا التقرير في الفترة المحددة',
}) => (
  <div className="rounded-control border border-dashed border-border-strong bg-surface-muted/50 px-4 py-10 text-center text-sm text-ink-muted">
    {message}
  </div>
);

interface MonthlyComparisonChartProps {
  data: MonthlySeriesPoint[];
  canViewFinancials: boolean;
}

const MONTHLY_SERIES = [
  {
    key: 'sales',
    label: 'المبيعات النهائية',
    short: 'مبيعات',
    color: FLOW_COLORS.sales,
  },
  {
    key: 'purchases',
    label: 'المشتريات',
    short: 'مشتريات',
    color: FLOW_COLORS.purchases,
  },
  {
    key: 'payroll',
    label: 'الرواتب والمخالصات',
    short: 'رواتب',
    color: FLOW_COLORS.payroll,
  },
  {
    key: 'productivity',
    label: 'إنتاجية الفنيين',
    short: 'إنتاجية',
    color: FLOW_COLORS.productivity,
  },
] as const;

export const MonthlyComparisonChart: React.FC<MonthlyComparisonChartProps> = ({ data, canViewFinancials }) => {
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const [showTable, setShowTable] = useState(false);

  if (!canViewFinancials) {
    return <EmptyReportState message="عرض الرسوم المالية يتطلب صلاحية (عرض البيانات المالية)" />;
  }

  if (!data || data.length === 0) {
    return <EmptyReportState />;
  }

  const visibleData = data.slice(-12);
  const maxVal = Math.max(1, ...visibleData.map((d) => Math.max(d.sales, d.purchases, d.payroll, d.productivity)));
  const chartH = 220;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <ul
          className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs font-semibold text-ink"
          aria-label="مفتاح الرسم"
        >
          {MONTHLY_SERIES.map((s) => (
            <li key={s.key} className="flex items-center gap-1.5">
              <span className="inline-block h-3 w-3 rounded-sm" style={{ backgroundColor: s.color }} aria-hidden />
              {s.label}
            </li>
          ))}
        </ul>
        <div
          role="group"
          aria-label="طريقة العرض"
          className="flex items-center gap-0.5 rounded-control bg-surface-muted p-0.5 print:hidden"
        >
          {[
            { table: false, label: 'رسم بياني', icon: BarChart3 },
            { table: true, label: 'جدول القيم', icon: Table2 },
          ].map(({ table, label, icon: Icon }) => (
            <button
              key={label}
              type="button"
              aria-pressed={showTable === table}
              aria-label={label}
              title={label}
              onClick={() => setShowTable(table)}
              className={`flex h-8 w-8 items-center justify-center rounded-control transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-soft-strong ${
                showTable === table ? 'bg-surface-card text-brand-ink shadow-card' : 'text-ink-muted hover:text-ink'
              }`}
            >
              <Icon className="h-4 w-4" aria-hidden />
            </button>
          ))}
        </div>
      </div>

      {showTable ? (
        <div className="overflow-x-auto">
          <table className="w-full text-start text-xs">
            <thead className="border-b border-border-subtle bg-surface-muted text-ink-muted">
              <tr>
                <th scope="col" className="px-3 py-2 text-start font-semibold">
                  الشهر
                </th>
                {MONTHLY_SERIES.map((s) => (
                  <th key={s.key} scope="col" className="px-3 py-2 text-end font-semibold">
                    {s.label}
                  </th>
                ))}
                <th scope="col" className="px-3 py-2 text-end font-semibold">
                  بعد المصروفات
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-subtle">
              {visibleData.map((point) => (
                <tr key={point.month}>
                  <th scope="row" className="whitespace-nowrap px-3 py-2 text-start font-semibold text-ink">
                    {point.label}
                  </th>
                  {MONTHLY_SERIES.map((s) => (
                    <td key={s.key} dir="ltr" className="px-3 py-2 text-start font-mono tabular-nums text-ink">
                      {formatCurrency(point[s.key])}
                    </td>
                  ))}
                  <td
                    dir="ltr"
                    className={`px-3 py-2 text-start font-mono font-bold tabular-nums ${
                      point.salesAfterExpenses >= 0 ? 'text-success-ink' : 'text-danger-ink'
                    }`}
                  >
                    {formatCurrency(point.salesAfterExpenses)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="relative overflow-x-auto pb-2">
          <div
            className="flex min-w-[560px] items-end justify-between gap-3 border-b border-border-strong px-2 pt-8"
            style={{ height: chartH + 40 }}
          >
            {visibleData.map((point, idx) => {
              const isHovered = hoveredIdx === idx;
              return (
                <div
                  key={point.month}
                  onMouseEnter={() => setHoveredIdx(idx)}
                  onMouseLeave={() => setHoveredIdx(null)}
                  className={`group relative flex flex-1 flex-col items-center rounded-t-control px-1 pt-2 transition-colors ${
                    isHovered ? 'bg-surface-muted' : ''
                  }`}
                >
                  {isHovered && (
                    <div className="pointer-events-none absolute -top-2 z-20 min-w-[175px] -translate-y-full rounded-control border border-border-subtle bg-surface-card p-2.5 text-[11px] text-ink shadow-overlay">
                      <div className="mb-1 border-b border-border-subtle pb-1 font-bold">{point.label}</div>
                      {MONTHLY_SERIES.map((s) => (
                        <div key={s.key} className="flex items-center justify-between gap-3">
                          <span className="flex items-center gap-1.5 text-ink-muted">
                            <span
                              className="inline-block h-2 w-2 rounded-sm"
                              style={{ backgroundColor: s.color }}
                              aria-hidden
                            />
                            {s.short}:
                          </span>
                          <span className="font-mono">{formatCurrency(point[s.key])}</span>
                        </div>
                      ))}
                      <div
                        className={`mt-1 flex justify-between gap-3 border-t border-border-subtle pt-1 font-bold ${
                          point.salesAfterExpenses >= 0 ? 'text-success-ink' : 'text-danger-ink'
                        }`}
                      >
                        <span>بعد المصروفات:</span>
                        <span className="font-mono">{formatCurrency(point.salesAfterExpenses)}</span>
                      </div>
                    </div>
                  )}

                  <div className="flex w-full items-end justify-center gap-0.5" style={{ height: chartH }}>
                    {MONTHLY_SERIES.map((s) => {
                      const v = point[s.key];
                      const h = Math.round((v / maxVal) * chartH);
                      return (
                        <div
                          key={s.key}
                          className="w-2.5 rounded-t-[4px] sm:w-3"
                          style={{
                            height: Math.max(v > 0 ? 4 : 0, h),
                            backgroundColor: s.color,
                          }}
                          title={`${s.short}: ${formatCurrency(v)}`}
                        />
                      );
                    })}
                  </div>

                  <div className="mt-2 whitespace-nowrap text-center text-[10px] font-semibold text-ink-muted sm:text-[11px]">
                    {point.label}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
};

export interface HorizontalBarItem {
  id: string;
  label: string;
  value: number;
  displayValue: string;
  subLabel?: string;
  colorClass?: string;
}

export const HorizontalBarList: React.FC<{
  items: HorizontalBarItem[];
  emptyMessage?: string;
  defaultColorClass?: string;
}> = ({ items, emptyMessage, defaultColorClass = 'bg-brand-primary' }) => {
  if (!items || items.length === 0) {
    return <EmptyReportState message={emptyMessage} />;
  }

  const maxVal = Math.max(1, ...items.map((i) => i.value));

  return (
    <div className="space-y-3">
      {items.map((item, idx) => {
        const pct = Math.max(3, Math.min(100, (item.value / maxVal) * 100));
        return (
          <div key={item.id || idx} className="space-y-1">
            <div className="flex items-center justify-between gap-2 text-xs">
              <div className="flex items-center gap-2 min-w-0">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded bg-surface-muted text-[10px] font-bold text-ink-muted">
                  {idx + 1}
                </span>
                <span className="truncate font-bold text-ink">{item.label}</span>
                {item.subLabel && (
                  <span className="hidden truncate text-[11px] text-ink-muted sm:inline">({item.subLabel})</span>
                )}
              </div>
              <span className="whitespace-nowrap font-mono font-black tabular-nums text-ink">{item.displayValue}</span>
            </div>
            <div className="h-2.5 w-full overflow-hidden rounded-full bg-surface-muted">
              <div
                className={`h-full rounded-full transition-all duration-500 ${item.colorClass || defaultColorClass}`}
                style={{ width: `${item.value <= 0 ? 0 : pct}%` }}
              />
            </div>
          </div>
        );
      })}
    </div>
  );
};

export interface DonutSlice {
  label: string;
  value: number;
  displayValue: string;
  color: string;
}

export const DonutBreakdownChart: React.FC<{
  slices: DonutSlice[];
  centerLabel?: string;
  centerValue?: string;
  emptyMessage?: string;
}> = ({ slices, centerLabel, centerValue, emptyMessage }) => {
  const validSlices = (slices || []).filter((s) => s.value > 0);
  const total = validSlices.reduce((s, i) => s + i.value, 0);

  if (validSlices.length === 0 || total <= 0) {
    return <EmptyReportState message={emptyMessage} />;
  }

  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  let offset = 0;

  return (
    <div className="@container">
      <div className="flex flex-col items-center gap-5 @md:flex-row @md:gap-6">
        <div className="relative w-36 h-36 flex-shrink-0">
          <svg viewBox="0 0 140 140" className="w-full h-full -rotate-90">
            <circle cx="70" cy="70" r={radius} fill="none" stroke="var(--color-surface-muted)" strokeWidth="18" />
            {validSlices.map((slice, i) => {
              const pct = slice.value / total;
              const dash = pct * circumference;
              // 2px surface gap between segments, so neighbouring fills never touch.
              const gap = validSlices.length > 1 ? Math.min(2, dash / 2) : 0;
              const strokeDasharray = `${dash - gap} ${circumference - dash + gap}`;
              const strokeDashoffset = -offset;
              offset += dash;
              return (
                <circle
                  key={i}
                  cx="70"
                  cy="70"
                  r={radius}
                  fill="none"
                  stroke={slice.color}
                  strokeWidth="18"
                  strokeDasharray={strokeDasharray}
                  strokeDashoffset={strokeDashoffset}
                  strokeLinecap="butt"
                />
              );
            })}
          </svg>
          {(centerLabel || centerValue) && (
            <div className="absolute inset-0 flex flex-col items-center justify-center text-center px-2">
              {centerLabel && <span className="text-[10px] font-semibold text-ink-muted">{centerLabel}</span>}
              {centerValue && <span className="mt-0.5 text-xs font-black leading-tight text-ink">{centerValue}</span>}
            </div>
          )}
        </div>

        <div className="w-full min-w-0 flex-1 space-y-2">
          {validSlices.map((slice, idx) => {
            const pct = Math.round((slice.value / total) * 1000) / 10;
            return (
              <div
                key={idx}
                className="flex items-center justify-between gap-2 rounded-control bg-surface-muted px-3 py-2 text-xs"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span
                    className="h-3 w-3 shrink-0 rounded-full"
                    style={{ backgroundColor: slice.color }}
                    aria-hidden
                  />
                  <span className="truncate font-bold text-ink">{slice.label}</span>
                </div>
                <div className="flex items-center gap-2 flex-shrink-0">
                  <span className="font-mono font-black tabular-nums text-ink">{slice.displayValue}</span>
                  <Badge tone="neutral">{pct}%</Badge>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
