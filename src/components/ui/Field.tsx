import React, { useId, useLayoutEffect, useRef } from 'react';
import { controlClasses } from './uiClasses';

export interface FieldProps {
  label: React.ReactNode;
  /** Help text under the control. Hidden while an error is shown. */
  hint?: React.ReactNode;
  error?: React.ReactNode;
  required?: boolean;
  className?: string;
  /**
   * Render prop that receives the ids to wire onto the control, so the label, hint and error are
   * announced together by screen readers.
   */
  children: (ids: { id: string; describedBy?: string; invalid: boolean }) => React.ReactNode;
}

/** Label + control + hint/error, laid out the same way on every form. */
export const Field: React.FC<FieldProps> = ({ label, hint, error, required = false, className = '', children }) => {
  const id = useId();
  const messageId = `${id}-msg`;
  const message = error || hint;
  return (
    <div className={`flex flex-col gap-1.5 ${className}`}>
      <label htmlFor={id} className="text-sm font-medium text-ink">
        {label}
        {required && (
          <span className="text-danger-ink ms-0.5" aria-hidden="true">
            *
          </span>
        )}
      </label>
      {children({ id, describedBy: message ? messageId : undefined, invalid: Boolean(error) })}
      {message && (
        <p id={messageId} className={`text-xs ${error ? 'text-danger-ink' : 'text-ink-muted'}`}>
          {message}
        </p>
      )}
    </div>
  );
};

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  invalid?: boolean;
  ref?: React.Ref<HTMLInputElement>;
}

export const Input: React.FC<InputProps> = ({ invalid = false, className = '', ...rest }) => (
  <input aria-invalid={invalid || undefined} className={controlClasses({ invalid, className })} {...rest} />
);

/**
 * An amount or quantity. Entering it selects the number, so typing replaces it: typing 3 over a starting 1
 * must give 3, not 13.
 */
export const NumberInput: React.FC<Omit<InputProps, 'type'>> = ({ onFocus, ...rest }) => (
  <Input
    type="number"
    inputMode="decimal"
    onFocus={(e) => {
      e.currentTarget.select();
      onFocus?.(e);
    }}
    {...rest}
  />
);

export interface SelectProps extends React.SelectHTMLAttributes<HTMLSelectElement> {
  invalid?: boolean;
  ref?: React.Ref<HTMLSelectElement>;
}

export const Select: React.FC<SelectProps> = ({ invalid = false, className = '', children, ...rest }) => (
  <select aria-invalid={invalid || undefined} className={controlClasses({ invalid, className: `pe-8 ${className}` })} {...rest}>
    {children}
  </select>
);

export interface TextareaProps extends React.TextareaHTMLAttributes<HTMLTextAreaElement> {
  invalid?: boolean;
  ref?: React.Ref<HTMLTextAreaElement>;
}

export const Textarea: React.FC<TextareaProps> = ({ invalid = false, className = '', rows = 3, ...rest }) => (
  <textarea
    rows={rows}
    aria-invalid={invalid || undefined}
    className={controlClasses({ invalid, className: `py-2 leading-relaxed ${className}` })}
    {...rest}
  />
);

/** Browsers that size a textarea to its text in CSS need no measuring. */
const SIZES_ITSELF = typeof CSS !== 'undefined' && CSS.supports('field-sizing', 'content');

/** A bare textarea that starts at one line and grows with its text, whether typed or loaded. */
export const AutoGrowTextarea: React.FC<Omit<TextareaProps, 'invalid'>> = ({ ref, className = '', rows = 1, ...rest }) => {
  const own = useRef<HTMLTextAreaElement | null>(null);
  useLayoutEffect(() => {
    const el = own.current;
    if (SIZES_ITSELF || !el) return;
    el.style.height = 'auto';
    // scrollHeight leaves the borders out; without them the last line would be cut.
    el.style.height = `${el.scrollHeight + el.offsetHeight - el.clientHeight}px`;
  }, [rest.value]);
  return (
    <textarea
      ref={(el) => {
        own.current = el;
        if (typeof ref === 'function') ref(el);
        else if (ref) ref.current = el;
      }}
      rows={rows}
      className={`field-sizing-content resize-none ${className}`}
      {...rest}
    />
  );
};

/**
 * Text entry for descriptions and notes: looks like an Input while the text is short, and Enter starts
 * a new line. Keep Input for names, codes, phone numbers and search.
 */
export const MultilineInput: React.FC<TextareaProps> = ({ invalid = false, className = '', ...rest }) => (
  <AutoGrowTextarea
    aria-invalid={invalid || undefined}
    className={controlClasses({ invalid, className: `block max-h-60 overflow-y-auto py-2 leading-normal ${className}` })}
    {...rest}
  />
);
