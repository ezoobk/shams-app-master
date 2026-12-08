import React from 'react';
import type { LucideIcon } from 'lucide-react';

export interface CardProps extends React.HTMLAttributes<HTMLElement> {
  /** Removes the inner padding, for cards that hold a table or a list edge to edge. */
  flush?: boolean;
  as?: 'div' | 'section' | 'article' | 'aside';
}

/** White surface with the standard border, radius and shadow. */
export const Card: React.FC<CardProps> = ({ flush = false, as: Tag = 'div', className = '', children, ...rest }) => (
  <Tag
    className={`bg-surface-card border border-border-subtle rounded-card shadow-card ${flush ? 'overflow-hidden' : 'p-4 sm:p-5'} ${className}`}
    {...rest}
  >
    {children}
  </Tag>
);

export interface CardHeaderProps {
  title: React.ReactNode;
  description?: React.ReactNode;
  icon?: LucideIcon;
  actions?: React.ReactNode;
  /** Adds padding and a bottom border, for use inside a `flush` card. */
  divided?: boolean;
  className?: string;
}

export const CardHeader: React.FC<CardHeaderProps> = ({
  title,
  description,
  icon: Icon,
  actions,
  divided = false,
  className = '',
}) => (
  <div
    className={`flex flex-wrap items-start justify-between gap-3 ${
      divided ? 'px-4 sm:px-5 py-3.5 border-b border-border-subtle' : 'mb-4'
    } ${className}`}
  >
    <div className="min-w-0 flex items-start gap-2.5">
      {Icon && <Icon className="w-5 h-5 mt-0.5 text-brand-primary shrink-0" aria-hidden="true" />}
      <div className="min-w-0">
        <h2 className="text-base font-bold text-ink">{title}</h2>
        {description && <p className="text-sm text-ink-muted mt-0.5">{description}</p>}
      </div>
    </div>
    {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
  </div>
);

export interface StatCardProps {
  label: React.ReactNode;
  value: React.ReactNode;
  /** Small line under the value, e.g. a trend or a comparison. */
  note?: React.ReactNode;
  noteTone?: 'muted' | 'success' | 'danger';
  icon?: LucideIcon;
  /** Makes the tile a button (a KPI that filters the list below it). */
  onClick?: () => void;
  active?: boolean;
  className?: string;
}

const NOTE_TONE: Record<NonNullable<StatCardProps['noteTone']>, string> = {
  muted: 'text-ink-muted',
  success: 'text-success-ink',
  danger: 'text-danger-ink',
};

/** KPI tile used at the top of list pages and the dashboard. */
export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  note,
  noteTone = 'muted',
  icon: Icon,
  onClick,
  active = false,
  className = '',
}) => {
  const body = (
    <>
      <span className="flex items-center justify-between gap-2 text-sm text-ink-muted">
        <span>{label}</span>
        {Icon && <Icon className="w-4 h-4 text-brand-primary" aria-hidden="true" />}
      </span>
      <span className="text-2xl font-bold text-ink tabular-nums">{value}</span>
      {note && <span className={`text-xs ${NOTE_TONE[noteTone]}`}>{note}</span>}
    </>
  );
  const base = `flex flex-col gap-1 text-start bg-surface-card rounded-card p-4 shadow-card border ${
    active ? 'border-brand-primary ring-1 ring-brand-primary' : 'border-border-subtle'
  } ${className}`;
  if (onClick) {
    return (
      <button
        type="button"
        onClick={onClick}
        aria-pressed={active}
        className={`${base} transition-colors hover:border-border-strong focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary`}
      >
        {body}
      </button>
    );
  }
  return <div className={base}>{body}</div>;
};
