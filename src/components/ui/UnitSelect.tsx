import { useState } from 'react';
import { UNITS, UNIT_DIMENSION_LABELS_AR, normalizeUnitPair, type UnitDimension } from '../../config/units';

export interface UnitValue {
  unit: string;
  unitCode: string | null;
}

interface UnitSelectProps {
  unit: string;
  unitCode?: string | null;
  onChange: (next: UnitValue) => void;
  className?: string;
  /** Accessible name; defaults to "الوحدة". */
  label?: string;
}

const CUSTOM = '__custom__';
const DIMENSIONS = Object.keys(UNIT_DIMENSION_LABELS_AR) as UnitDimension[];

/**
 * Standard unit picker (grouped by count/length/area/…) with a free-text "other" escape hatch.
 * Legacy text such as "ق" or "متر مربع" is recognized and shown as its standard unit.
 */
export function UnitSelect({ unit, unitCode, onChange, className = '', label = 'الوحدة' }: UnitSelectProps) {
  const resolved = normalizeUnitPair(unit, unitCode);
  const [forceCustom, setForceCustom] = useState(false);
  const isCustom = forceCustom || (resolved.unitCode === null && resolved.unit !== '');
  const selectValue = isCustom ? CUSTOM : (resolved.unitCode ?? '');

  return (
    <div className={`flex gap-1.5 min-w-0 ${className}`}>
      <select
        aria-label={label}
        className="min-w-0 flex-1 p-2 border border-slate-300 rounded outline-none bg-white text-sm"
        value={selectValue}
        onChange={(e) => {
          const v = e.target.value;
          if (v === CUSTOM) {
            setForceCustom(true);
            onChange({ unit: resolved.unitCode ? '' : resolved.unit, unitCode: null });
            return;
          }
          setForceCustom(false);
          onChange(normalizeUnitPair('', v || null));
        }}
      >
        <option value="">— اختر الوحدة —</option>
        {DIMENSIONS.map((dim) => (
          <optgroup key={dim} label={UNIT_DIMENSION_LABELS_AR[dim]}>
            {UNITS.filter((u) => u.dimension === dim).map((u) => (
              <option key={u.code} value={u.code}>
                {u.labelAr}
              </option>
            ))}
          </optgroup>
        ))}
        <option value={CUSTOM}>وحدة أخرى…</option>
      </select>
      {isCustom && (
        <input
          type="text"
          aria-label={`${label} (نص حر)`}
          placeholder="اكتب الوحدة"
          className="min-w-0 w-24 p-2 border border-slate-300 rounded outline-none text-sm"
          value={resolved.unit}
          onChange={(e) => onChange({ unit: e.target.value, unitCode: null })}
          onBlur={() => {
            // Typing a known unit ("كيلو") snaps back to the standard one.
            const pair = normalizeUnitPair(resolved.unit, null);
            if (pair.unitCode) {
              setForceCustom(false);
              onChange(pair);
            }
          }}
        />
      )}
    </div>
  );
}
