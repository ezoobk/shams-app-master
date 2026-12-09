import { useRef, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { formatCurrency } from '../../utils/formatters';
import type { MasterMaterial } from '../../types';

interface PortalDropdownProps {
  coords: { top: number; left: number; width: number } | null;
  suggestions: MasterMaterial[];
  highlightedIndex: number;
  onSelect: (material: MasterMaterial | null) => void;
  onHover: (index: number) => void;
  isNew?: boolean;
}

export const PortalDropdown = ({
  coords,
  suggestions,
  highlightedIndex,
  onSelect,
  onHover,
  isNew,
}: PortalDropdownProps) => {
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (containerRef.current) {
      const activeEl = containerRef.current.children[highlightedIndex] as HTMLElement | undefined;
      if (activeEl) {
        activeEl.scrollIntoView({ block: 'nearest' });
      }
    }
  }, [highlightedIndex]);

  if (!coords) return null;
  return createPortal(
    <div
      ref={containerRef}
      style={{ position: 'absolute', top: coords.top + 4, left: coords.left, width: coords.width, zIndex: 99999 }}
      className="bg-surface-card border border-border-subtle shadow-overlay rounded-control max-h-56 overflow-y-auto"
      onMouseDown={(e) => e.preventDefault()}
    >
      {suggestions.map((mm, idx) => (
        <div
          key={mm.id}
          className={`p-3 cursor-pointer flex justify-between items-center border-b border-border-subtle ${highlightedIndex === idx ? 'bg-brand-soft' : 'hover:bg-surface-muted'}`}
          onClick={() => onSelect(mm)}
          onMouseEnter={() => onHover(idx)}
        >
          <span className="font-semibold text-ink">
            {mm.name}{' '}
            {mm.shortName ? (
              <span className="text-sm text-ink-muted bg-surface-muted px-1 rounded me-1 font-normal">
                {mm.shortName}
              </span>
            ) : (
              ''
            )}
          </span>
          <span className="text-brand-ink text-sm font-bold tabular-nums">{formatCurrency(mm.defaultPrice)}</span>
        </div>
      ))}
      {isNew && (
        <div
          className={`p-3 text-sm flex justify-between cursor-pointer ${highlightedIndex === suggestions.length ? 'bg-brand-soft text-brand-ink' : 'text-ink-muted bg-surface-muted'}`}
          onClick={() => onSelect(null)}
          onMouseEnter={() => onHover(suggestions.length)}
        >
          <span>سيتم حفظها كمادة جديدة تلقائياً</span>
          <span className="text-xs bg-surface-card text-ink-muted border border-border-subtle px-2 py-1 rounded">
            جديد
          </span>
        </div>
      )}
    </div>,
    document.body,
  );
};
