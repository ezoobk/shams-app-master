import React from 'react';
import type { LucideIcon } from 'lucide-react';

export type MetricTone = 'ink' | 'brand' | 'success' | 'danger' | 'warning';

const VALUE_TONE: Record<MetricTone, string> = {
  ink: 'text-ink',
  brand: 'text-brand-primary',
  success: 'text-success-ink',
  danger: 'text-danger-ink',
  warning: 'text-warning-ink',
};

export interface DashboardMetricBoxProps {
  label: React.ReactNode;
  value: React.ReactNode;
  /** Small text after the value: a unit, a currency, or a "(n total)" hint. */
  unit?: React.ReactNode;
  icon: LucideIcon;
  tone?: MetricTone;
  /** Makes the box a button that opens the related list. */
  onClick?: () => void;
  title?: string;
  className?: string;
}

/** Number box inside a dashboard section card. */
export const DashboardMetricBox: React.FC<DashboardMetricBoxProps> = ({
  label,
  value,
  unit,
  icon: Icon,
  tone = 'ink',
  onClick,
  title,
  className = '',
}) => {
  const body = (
    <>
      <span className="min-w-0 flex flex-col gap-1 text-start">
        <span className="text-xs font-medium text-ink-muted">{label}</span>
        <span className={`text-xl sm:text-2xl font-bold tabular-nums ${VALUE_TONE[tone]}`}>
          {value}
          {unit && <span className="text-xs font-medium text-ink-muted ms-1.5">{unit}</span>}
        </span>
      </span>
      <span className="w-9 h-9 rounded-control bg-surface-card border border-border-subtle text-brand-primary flex items-center justify-center shrink-0">
        <Icon className="w-[18px] h-[18px]" aria-hidden="true" />
      </span>
    </>
  );
  const base = `flex items-center justify-between gap-3 p-3.5 rounded-control bg-surface-app border border-border-subtle ${className}`;
  if (!onClick) return <div className={base}>{body}</div>;
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      className={`${base} transition-colors hover:border-border-strong hover:bg-surface-card focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary`}
    >
      {body}
    </button>
  );
};

/** "المبلغ بالحروف" line under a money total. */
export const AmountInWords: React.FC<{ label: string; words: string }> = ({ label, words }) => (
  <p className="mt-3 pt-3 border-t border-border-subtle text-xs text-ink-muted truncate" title={words}>
    {label} <span className="font-semibold text-ink">{words}</span>
  </p>
);
