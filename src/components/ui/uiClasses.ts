/**
 * Class builders behind the shared components, kept apart from the .tsx files so fast refresh
 * works and so plain elements (a <Link>, a <label>) can borrow the same look.
 */

export type ButtonVariant = 'primary' | 'secondary' | 'soft' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

const BUTTON_VARIANT: Record<ButtonVariant, string> = {
  // `btn-primary` (index.css): on app pages it rests white and takes the brand colour on hover/press.
  primary:
    'btn-primary border border-transparent bg-brand-primary text-white shadow-card hover:bg-brand-primary-hover active:bg-brand-primary-hover',
  // `btn-secondary` (index.css): same brand hover/press as `btn-primary` on app pages.
  secondary:
    'btn-secondary bg-surface-card text-ink border border-border-subtle hover:bg-surface-muted hover:border-border-strong',
  soft: 'bg-brand-soft text-brand-ink hover:bg-brand-soft-strong',
  ghost: 'bg-transparent text-ink-muted hover:bg-surface-muted hover:text-ink',
  danger: 'bg-red-600 text-white shadow-card hover:bg-red-700',
};

const BUTTON_SIZE: Record<ButtonSize, string> = {
  sm: 'h-8 px-3 text-xs gap-1.5',
  md: 'h-10 px-4 text-sm gap-2',
  lg: 'h-12 px-5 text-base gap-2',
};

/** Square, padding-free sizes for icon-only buttons (padding would squeeze the icon). */
const ICON_ONLY_SIZE: Record<ButtonSize, string> = {
  sm: 'h-8 w-8',
  md: 'h-10 w-10',
  lg: 'h-12 w-12',
};

export const BUTTON_ICON_SIZE: Record<ButtonSize, string> = {
  sm: 'w-3.5 h-3.5',
  md: 'w-4 h-4',
  lg: 'w-5 h-5',
};

export function buttonClasses({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  iconOnly = false,
  className = '',
}: {
  variant?: ButtonVariant;
  size?: ButtonSize;
  fullWidth?: boolean;
  iconOnly?: boolean;
  className?: string;
} = {}): string {
  return [
    'inline-flex items-center justify-center shrink-0 whitespace-nowrap rounded-control font-semibold transition-colors',
    'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary',
    'disabled:opacity-50 disabled:cursor-not-allowed disabled:pointer-events-none',
    BUTTON_VARIANT[variant],
    iconOnly ? ICON_ONLY_SIZE[size] : BUTTON_SIZE[size],
    fullWidth ? 'w-full' : '',
    className,
  ]
    .filter(Boolean)
    .join(' ');
}

export type BadgeTone = 'neutral' | 'brand' | 'success' | 'warning' | 'danger' | 'info';

export const BADGE_TONE: Record<BadgeTone, { badge: string; dot: string }> = {
  neutral: { badge: 'bg-surface-muted text-ink-muted', dot: 'bg-slate-400' },
  brand: { badge: 'bg-brand-soft text-brand-ink', dot: 'bg-brand-primary' },
  success: { badge: 'bg-success-soft text-success-ink', dot: 'bg-success-ink' },
  warning: { badge: 'bg-warning-soft text-warning-ink', dot: 'bg-warning-ink' },
  danger: { badge: 'bg-danger-soft text-danger-ink', dot: 'bg-danger-ink' },
  info: { badge: 'bg-info-soft text-info-ink', dot: 'bg-info-ink' },
};

export function badgeClasses(tone: BadgeTone = 'neutral', className = ''): string {
  return [
    'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap',
    BADGE_TONE[tone].badge,
    className,
  ]
    .filter(Boolean)
    .join(' ');
}

/** True when `className` sets its own width (w-48, md:w-56, w-auto…), so the control must not force w-full. */
function setsWidth(className: string): boolean {
  return /(^|\s)([a-z0-9-]+:)*!?w-/.test(className);
}

export function controlClasses({ invalid = false, className = '' }: { invalid?: boolean; className?: string } = {}): string {
  return [
    setsWidth(className) ? '' : 'w-full',
    'min-h-10 rounded-control border bg-surface-card px-3 text-sm text-ink placeholder:text-slate-400',
    'transition-colors focus:outline-none focus:ring-2',
    invalid
      ? 'border-danger-ink focus:ring-danger-soft'
      : 'border-border-strong hover:border-slate-400 focus:border-brand-primary focus:ring-brand-soft-strong',
    'disabled:bg-surface-muted disabled:text-ink-muted disabled:cursor-not-allowed',
    className,
  ]
    .filter(Boolean)
    .join(' ');
}
