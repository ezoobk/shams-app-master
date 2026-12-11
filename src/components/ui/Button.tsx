import React from 'react';
import { Loader2, type LucideIcon } from 'lucide-react';
import { BUTTON_ICON_SIZE as ICON_SIZE, buttonClasses, type ButtonSize, type ButtonVariant } from './uiClasses';

export type { ButtonSize, ButtonVariant } from './uiClasses';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  /** Icon shown before the label (start side, so it flips with RTL). */
  icon?: LucideIcon;
  /** Icon shown after the label. */
  iconEnd?: LucideIcon;
  /** Shows a spinner and disables the button. */
  loading?: boolean;
  fullWidth?: boolean;
  ref?: React.Ref<HTMLButtonElement>;
}

/**
 * The one button used across ضُحى. Defaults to `type="button"` so it never submits a form by accident.
 */
export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  icon: Icon,
  iconEnd: IconEnd,
  loading = false,
  fullWidth = false,
  className,
  disabled,
  type = 'button',
  children,
  ...rest
}) => {
  const iconClass = ICON_SIZE[size];
  return (
    <button
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonClasses({ variant, size, fullWidth, className })}
      {...rest}
    >
      {loading ? (
        <Loader2 className={`${iconClass} animate-spin`} aria-hidden="true" />
      ) : (
        Icon && <Icon className={iconClass} aria-hidden="true" />
      )}
      {children}
      {IconEnd && !loading && <IconEnd className={iconClass} aria-hidden="true" />}
    </button>
  );
};

export interface IconButtonProps extends Omit<ButtonProps, 'icon' | 'iconEnd' | 'children' | 'fullWidth'> {
  icon: LucideIcon;
  /** Required: icon-only buttons need an accessible name. */
  label: string;
}

/** Square icon-only button with an accessible label and a matching tooltip. */
export const IconButton: React.FC<IconButtonProps> = ({
  icon: Icon,
  label,
  variant = 'ghost',
  size = 'md',
  className = '',
  type = 'button',
  loading = false,
  disabled,
  ...rest
}) => (
  <button
    type={type}
    aria-label={label}
    title={label}
    disabled={disabled || loading}
    className={buttonClasses({ variant, size, iconOnly: true, className })}
    {...rest}
  >
    {loading ? (
      <Loader2 className={`${ICON_SIZE[size]} shrink-0 animate-spin`} aria-hidden="true" />
    ) : (
      <Icon className={`${ICON_SIZE[size]} shrink-0`} aria-hidden="true" />
    )}
  </button>
);
