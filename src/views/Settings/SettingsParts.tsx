import React from 'react';
import { AlertCircle, CheckCircle2 } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';

export interface SegmentedOption<T extends string | number> {
  value: T;
  label: React.ReactNode;
  icon?: LucideIcon;
}

/** Pill group for picking one of a few values; each pill reports its state with aria-pressed. */
export function SegmentedControl<T extends string | number>({
  options,
  value,
  onChange,
  ariaLabel,
  disabled = false,
  className = '',
}: {
  options: SegmentedOption<T>[];
  value: T;
  onChange: (value: T) => void;
  ariaLabel: string;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <div
      role="group"
      aria-label={ariaLabel}
      className={`inline-flex flex-wrap rounded-control bg-surface-muted p-0.5 gap-0.5 ${className}`}
    >
      {options.map(({ value: optionValue, label, icon: Icon }) => {
        const active = optionValue === value;
        return (
          <button
            key={String(optionValue)}
            type="button"
            disabled={disabled}
            aria-pressed={active}
            onClick={() => onChange(optionValue)}
            className={`h-9 inline-flex items-center justify-center gap-1.5 px-3 rounded-control text-xs font-semibold whitespace-nowrap transition-colors cursor-pointer disabled:cursor-not-allowed disabled:opacity-60 ${
              active ? 'bg-surface-card text-brand-ink shadow-card' : 'text-ink-muted hover:text-ink'
            }`}
          >
            {Icon && <Icon className="w-4 h-4 shrink-0" aria-hidden="true" />}
            {label}
          </button>
        );
      })}
    </div>
  );
}

/** Muted block holding one setting: title, explanation, optional badge and an action on the end side. */
export const SettingBlock: React.FC<{
  title: React.ReactNode;
  description?: React.ReactNode;
  icon?: LucideIcon;
  badge?: React.ReactNode;
  action?: React.ReactNode;
  children?: React.ReactNode;
  className?: string;
}> = ({ title, description, icon: Icon, badge, action, children, className = '' }) => (
  <div className={`rounded-control border border-border-subtle bg-surface-muted p-4 space-y-3 ${className}`}>
    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2 text-sm font-bold text-ink">
          {Icon && <Icon className="w-4 h-4 text-brand-primary shrink-0" aria-hidden="true" />}
          <span>{title}</span>
          {badge}
        </div>
        {description && <p className="text-xs text-ink-muted mt-1">{description}</p>}
      </div>
      {action && <div className="flex flex-wrap items-center gap-2 shrink-0">{action}</div>}
    </div>
    {children}
  </div>
);

/** Checkbox setting with a title and explanation; the whole block is the click target. */
export const ToggleBlock: React.FC<{
  checked: boolean;
  onChange: (checked: boolean) => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  badge?: React.ReactNode;
  disabled?: boolean;
}> = ({ checked, onChange, title, description, badge, disabled = false }) => (
  <label
    className={`flex items-start gap-3 rounded-control border border-border-subtle bg-surface-muted p-4 transition-colors ${
      disabled ? 'cursor-not-allowed opacity-75' : 'cursor-pointer hover:border-border-strong'
    }`}
  >
    <input
      type="checkbox"
      disabled={disabled}
      checked={checked}
      onChange={(e) => {
        if (disabled) return;
        onChange(e.target.checked);
      }}
      className="mt-0.5 w-5 h-5 shrink-0 accent-brand-primary disabled:cursor-not-allowed"
    />
    <span className="min-w-0">
      <span className="flex flex-wrap items-center gap-2 text-sm font-bold text-ink">
        <span>{title}</span>
        {badge}
      </span>
      {description && <span className="block text-xs text-ink-muted mt-1">{description}</span>}
    </span>
  </label>
);

/** Inline result line after a save or a connection test. */
export const StatusNote: React.FC<{ type: 'success' | 'error' | 'warning'; children: React.ReactNode }> = ({
  type,
  children,
}) => {
  const tone =
    type === 'success'
      ? 'bg-success-soft text-success-ink'
      : type === 'warning'
        ? 'bg-warning-soft text-warning-ink'
        : 'bg-danger-soft text-danger-ink';
  const Icon = type === 'success' ? CheckCircle2 : AlertCircle;
  return (
    <div
      role={type === 'success' ? 'status' : 'alert'}
      className={`flex items-start gap-2 rounded-control px-3 py-2 text-xs font-semibold ${tone}`}
    >
      <Icon className="w-4 h-4 mt-px shrink-0" aria-hidden="true" />
      <span>{children}</span>
    </div>
  );
};
