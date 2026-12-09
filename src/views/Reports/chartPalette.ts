/**
 * Categorical series colours for report charts, in fixed order (never cycled).
 * Validated with the dataviz palette checker on the white card surface:
 * worst adjacent CVD ΔE 11.8, normal-vision ΔE 23.8. Slots 2–4 sit under 3:1
 * against white, so every chart using them also shows the values as text
 * (legend + tooltip + value list or table).
 */
export const SERIES_COLORS = ['#257de0', '#f47230', '#00b894', '#f2a600'] as const;

/** The four money flows in the executive charts keep the same colour everywhere they appear. */
export const FLOW_COLORS = {
  sales: SERIES_COLORS[0],
  purchases: SERIES_COLORS[1],
  payroll: SERIES_COLORS[2],
  productivity: SERIES_COLORS[3],
} as const;

export interface ColoredSlice {
  label: string;
  value: number;
  displayValue: string;
  color: string;
}

/**
 * Colours donut slices in fixed series order. Past the fourth slice the rest fold into one
 * neutral "أخرى" slice (a fifth hue would not stay distinguishable), whose display text
 * comes from `formatRest(totalValue, restSlices)`.
 */
export function colorSlices<T extends Omit<ColoredSlice, 'color'>>(
  slices: T[],
  formatRest: (total: number, rest: T[]) => string,
): ColoredSlice[] {
  const colored: ColoredSlice[] = slices.slice(0, SERIES_COLORS.length).map((s, i) => ({
    label: s.label,
    value: s.value,
    displayValue: s.displayValue,
    color: SERIES_COLORS[i],
  }));
  const rest = slices.slice(SERIES_COLORS.length);
  if (rest.length > 0) {
    const total = rest.reduce((a, s) => a + s.value, 0);
    colored.push({
      label: `أخرى (${rest.length})`,
      value: total,
      displayValue: formatRest(total, rest),
      color: 'var(--color-border-strong)',
    });
  }
  return colored;
}
