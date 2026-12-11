import React from 'react';
import type { HRShift } from '../../../../types';

interface ShiftPickListProps {
  shifts: HRShift[];
  selectedIds: string[];
  onToggle: (shiftId: string) => void;
  className?: string;
}

/** Checkbox list of shifts with colour dot and working hours; used by the employee and bulk-shift dialogs. */
export const ShiftPickList: React.FC<ShiftPickListProps> = ({ shifts, selectedIds, onToggle, className = '' }) => (
  <div className={`grid max-h-56 gap-2 overflow-y-auto ${className}`}>
    {shifts.map(s => {
      const checked = selectedIds.includes(s.id);
      return (
        <label
          key={s.id}
          className={`flex cursor-pointer items-start gap-2.5 rounded-control border p-2.5 text-xs transition-colors focus-within:ring-2 focus-within:ring-brand-soft-strong ${
            checked ? 'border-brand-primary bg-brand-soft' : 'border-border-subtle bg-surface-card hover:bg-surface-muted'
          }`}
        >
          <input
            type="checkbox"
            checked={checked}
            onChange={() => onToggle(s.id)}
            className="mt-0.5 h-4 w-4 shrink-0 rounded accent-brand-primary"
          />
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-1.5">
              <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: s.color || '#2563eb' }} aria-hidden />
              <span className="truncate font-bold text-ink">{s.name}</span>
            </span>
            <span className="mt-0.5 block font-mono text-[11px] tabular-nums text-ink-muted">
              {s.startTime} - {s.endTime} ({s.workHours} س)
            </span>
          </span>
        </label>
      );
    })}
  </div>
);
