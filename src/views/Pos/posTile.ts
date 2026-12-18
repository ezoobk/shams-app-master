import type React from "react";
import type { PosSettings } from "../../config/posSale";

/** Looks of board buttons, shared by the sale screen and its layout editor. */

/** Narrowest a button may get before a row drops a column. */
const MIN_WIDTH: Record<PosSettings["buttonSize"], number> = {
  sm: 96,
  md: 124,
  lg: 156,
};

const SIZE_CLASS: Record<PosSettings["buttonSize"], string> = {
  sm: "min-h-16 p-2 text-sm",
  md: "min-h-20 p-3 text-sm",
  lg: "min-h-28 p-4 text-base",
};

/** Up to `columns` per row, fewer when the board is too narrow for buttons of this size. */
export const boardGridStyle = (
  size: PosSettings["buttonSize"],
  columns: number,
): React.CSSProperties => ({
  gridTemplateColumns: `repeat(auto-fill, minmax(max(${MIN_WIDTH[size]}px, calc(100% / ${columns} - 0.5rem)), 1fr))`,
});

export const tileClass = (size: PosSettings["buttonSize"]): string =>
  `w-full rounded-card border border-border-subtle bg-surface-card shadow-card text-start font-semibold text-ink
    hover:border-brand-primary hover:bg-brand-soft/40 active:scale-[0.98] transition flex flex-col justify-between gap-1
    focus-visible:outline-2 focus-visible:outline-brand-primary disabled:opacity-50 disabled:cursor-not-allowed ${SIZE_CLASS[size]}`;

export const tileColorStyle = (
  color: string | null | undefined,
): React.CSSProperties | undefined =>
  color
    ? { borderInlineStartWidth: 6, borderInlineStartColor: color }
    : undefined;
