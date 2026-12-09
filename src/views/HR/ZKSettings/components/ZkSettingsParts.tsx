import React from 'react';
import type { HRSettings } from '../../../../types';
import { controlClasses } from '../../../../components/ui/uiClasses';

export type ZkFormSettings = HRSettings;
export type ZkSettingsPatch = (patch: Partial<HRSettings>) => void;

interface NumberRuleProps {
  label: React.ReactNode;
  unit: React.ReactNode;
  hint?: React.ReactNode;
  value: number | undefined;
  onChange: (value: number) => void;
  min?: number;
  step?: number | string;
}

/** A labelled number box with its unit beside it and a help line under it. */
export const NumberRule: React.FC<NumberRuleProps> = ({ label, unit, hint, value, onChange, min, step }) => {
  const id = React.useId();
  return (
    <div className="space-y-1.5 rounded-control bg-surface-muted p-3.5">
      <label htmlFor={id} className="block text-xs font-bold text-ink">
        {label}
      </label>
      <div className="flex items-center gap-2">
        <input
          id={id}
          type="number"
          inputMode="decimal"
          min={min}
          step={step}
          value={value}
          onChange={e => onChange(Number(e.target.value))}
          aria-describedby={hint ? `${id}-hint` : undefined}
          className={controlClasses({ className: 'w-24 text-center font-mono font-bold' })}
        />
        <span className="text-xs font-semibold text-ink-muted">{unit}</span>
      </div>
      {hint && (
        <p id={`${id}-hint`} className="text-[11px] leading-relaxed text-ink-muted">
          {hint}
        </p>
      )}
    </div>
  );
};
