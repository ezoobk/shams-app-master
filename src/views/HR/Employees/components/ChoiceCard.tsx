import React from 'react';
import type { LucideIcon } from 'lucide-react';

interface ChoiceCardProps {
  name: string;
  checked: boolean;
  onSelect: () => void;
  title: React.ReactNode;
  description?: React.ReactNode;
  icon?: LucideIcon;
}

/** Radio option drawn as a selectable card (title, help text, optional icon). */
export const ChoiceCard: React.FC<ChoiceCardProps> = ({ name, checked, onSelect, title, description, icon: Icon }) => (
  <label
    className={`flex cursor-pointer items-start gap-2.5 rounded-control border p-3 text-xs transition-colors focus-within:ring-2 focus-within:ring-brand-soft-strong ${
      checked ? 'border-brand-primary bg-brand-soft' : 'border-border-subtle bg-surface-card hover:bg-surface-muted'
    }`}
  >
    <input type="radio" name={name} checked={checked} onChange={onSelect} className="mt-0.5 shrink-0 accent-brand-primary" />
    {Icon && (
      <span
        className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-control ${
          checked ? 'bg-brand-primary text-white' : 'bg-surface-muted text-ink-muted'
        }`}
      >
        <Icon className="h-4 w-4" aria-hidden />
      </span>
    )}
    <span className="min-w-0">
      <span className="block font-bold text-ink">{title}</span>
      {description && <span className="mt-0.5 block text-[11px] text-ink-muted">{description}</span>}
    </span>
  </label>
);
