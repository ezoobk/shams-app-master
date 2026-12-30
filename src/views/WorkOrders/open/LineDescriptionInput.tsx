import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { MultilineInput } from '../../../components/ui/Field';
import { matchLineSuggestions, OPEN_ORDER_LINE_KIND_LABELS, type LineSuggestion } from '../../../config/openWorkOrder';

export interface LineDescriptionInputProps {
  label: string;
  value: string;
  disabled: boolean;
  suggestions: LineSuggestion[];
  onChange: (desc: string) => void;
  onPick: (suggestion: LineSuggestion) => void;
}

const LIST_HEIGHT = 240;

/** A line's description; materials in stock and descriptions from earlier orders are offered while typing. */
export const LineDescriptionInput: React.FC<LineDescriptionInputProps> = ({ label, value, disabled, suggestions, onChange, onPick }) => {
  const listId = useId();
  const input = useRef<HTMLTextAreaElement>(null);
  const [box, setBox] = useState<React.CSSProperties | null>(null);
  /** −1 until an arrow is pressed, so Enter still starts a new line while typing. */
  const [active, setActive] = useState(-1);
  const typing = box !== null;
  const matches = useMemo(() => (typing ? matchLineSuggestions(suggestions, value) : []), [typing, suggestions, value]);
  const open = matches.length > 0;

  const place = () => {
    const r = input.current?.getBoundingClientRect();
    if (!r) return setBox(null);
    const across = { left: r.left, width: r.width };
    const below = window.innerHeight - r.bottom - 8;
    // Near the bottom of the screen the list opens upwards.
    if (below < LIST_HEIGHT && r.top > below) {
      setBox({ ...across, bottom: window.innerHeight - r.top + 4, maxHeight: Math.min(LIST_HEIGHT, r.top - 8) });
    } else setBox({ ...across, top: r.bottom + 4, maxHeight: Math.min(LIST_HEIGHT, below) });
  };
  const close = () => {
    setBox(null);
    setActive(-1);
  };

  // The list is drawn over the page, outside the table that would cut it, and follows the field.
  useEffect(() => {
    if (!typing) return;
    place();
    window.addEventListener('scroll', place, true);
    window.addEventListener('resize', place);
    return () => {
      window.removeEventListener('scroll', place, true);
      window.removeEventListener('resize', place);
    };
  }, [typing, value]);

  const pick = (s: LineSuggestion) => {
    onPick(s);
    close();
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (!open) return;
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault();
      const step = e.key === 'ArrowDown' ? 1 : -1;
      setActive((i) => (i < 0 && step < 0 ? matches.length - 1 : (i + step + matches.length) % matches.length));
    } else if (e.key === 'Enter' && active >= 0) {
      e.preventDefault();
      pick(matches[active]);
    } else if (e.key === 'Escape') {
      // Only the list closes, not the order's window.
      e.preventDefault();
      e.stopPropagation();
      close();
    }
  };

  return (
    <>
      <MultilineInput
        ref={input}
        role="combobox"
        aria-label={label}
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open && active >= 0 ? `${listId}-${active}` : undefined}
        autoComplete="off"
        value={value}
        maxLength={300}
        disabled={disabled}
        placeholder="مثال: إسمنت"
        onChange={(e) => {
          onChange(e.target.value);
          setActive(-1);
          place();
        }}
        onKeyDown={onKeyDown}
        onBlur={close}
      />
      {open &&
        box &&
        createPortal(
          <ul
            id={listId}
            role="listbox"
            aria-label="مواد وبيانات من أوامر سابقة"
            dir="rtl"
            style={box}
            className="fixed z-[130] overflow-y-auto rounded-control border border-border-subtle bg-surface-card shadow-overlay text-sm"
            // Keeps the focus in the field, so the click lands before the list closes.
            onMouseDown={(e) => e.preventDefault()}
          >
            {matches.map((s, i) => (
              <li
                key={s.materialId ? `m${s.materialId}` : s.desc}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={i === active}
                ref={i === active ? (el) => el?.scrollIntoView({ block: 'nearest' }) : undefined}
                className={`cursor-pointer px-3 py-2 ${i === active ? 'bg-brand-soft' : 'hover:bg-surface-muted'}`}
                onClick={() => pick(s)}
              >
                <span className="block text-ink whitespace-pre-line break-words">{s.desc}</span>
                <span className="block text-xs text-ink-muted">
                  {s.materialId ? 'مادة من المخزون' : OPEN_ORDER_LINE_KIND_LABELS[s.kind]} · {s.unit}
                </span>
              </li>
            ))}
          </ul>,
          document.body
        )}
    </>
  );
};
