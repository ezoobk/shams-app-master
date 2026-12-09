import React, { useEffect, useId, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { CornerDownLeft, Search } from 'lucide-react';
import { useI18n } from '../../context/I18nContext';
import { filterCommandItems, type CommandItem } from './navItems';

export interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
  items: CommandItem[];
  onSelect: (item: CommandItem) => void;
}

/** Ctrl K search: type part of a page or section name, Enter opens it. */
export const CommandPalette: React.FC<CommandPaletteProps> = ({ isOpen, onClose, items, onSelect }) => {
  if (!isOpen || typeof document === 'undefined') return null;
  // Mounted only while open, so every opening starts with an empty query.
  return createPortal(<PaletteBody onClose={onClose} items={items} onSelect={onSelect} />, document.body);
};

const PaletteBody: React.FC<Omit<CommandPaletteProps, 'isOpen'>> = ({ onClose, items, onSelect }) => {
  const { t, isRtl } = useI18n();
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const listId = useId();
  const results = useMemo(() => filterCommandItems(items, query), [items, query]);
  const activeIndex = Math.min(active, Math.max(results.length - 1, 0));

  useEffect(() => {
    const previouslyFocused = document.activeElement as HTMLElement | null;
    inputRef.current?.focus();
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previousOverflow;
      previouslyFocused?.focus?.();
    };
  }, []);

  useEffect(() => {
    listRef.current?.querySelector<HTMLElement>('[aria-selected="true"]')?.scrollIntoView({ block: 'nearest' });
  }, [activeIndex]);

  const choose = (item: CommandItem | undefined) => {
    if (!item) return;
    onClose();
    onSelect(item);
  };

  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActive(results.length ? (activeIndex + 1) % results.length : 0);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActive(results.length ? (activeIndex - 1 + results.length) % results.length : 0);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      choose(results[activeIndex]);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    } else if (e.key === 'Tab') {
      e.preventDefault();
    }
  };

  const optionId = (i: number) => `${listId}-opt-${i}`;

  return (
    <div
      className="fixed inset-0 z-[130] bg-slate-900/40 backdrop-blur-xs flex items-start justify-center px-3 pt-[12vh]"
      dir={isRtl ? 'rtl' : 'ltr'}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label={t('search.open')}
        className="w-full max-w-xl bg-surface-card border border-border-subtle rounded-2xl shadow-overlay overflow-hidden animate-in fade-in zoom-in-95 duration-100"
        onKeyDown={onKeyDown}
      >
        <div className="flex items-center gap-3 px-4 h-14 border-b border-border-subtle">
          <Search className="w-5 h-5 text-ink-muted shrink-0" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            role="combobox"
            aria-expanded="true"
            aria-controls={listId}
            aria-autocomplete="list"
            aria-activedescendant={results.length ? optionId(activeIndex) : undefined}
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
            }}
            placeholder={t('search.placeholder')}
            className="flex-1 min-w-0 h-full bg-transparent text-base text-ink placeholder:text-ink-muted outline-none"
          />
          <kbd className="hidden sm:inline-block font-sans text-[11px] text-ink-muted border border-border-subtle rounded-md px-1.5 py-0.5">
            Esc
          </kbd>
        </div>

        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          aria-label={t('search.open')}
          className="max-h-[50vh] overflow-y-auto p-2"
        >
          {results.map((item, i) => {
            const Icon = item.icon;
            const selected = i === activeIndex;
            return (
              <li
                key={item.key}
                id={optionId(i)}
                role="option"
                aria-selected={selected}
                onMouseMove={() => setActive(i)}
                onClick={() => choose(item)}
                className={`flex items-center gap-3 h-11 px-3 rounded-control cursor-pointer ${
                  selected ? 'bg-brand-soft text-brand-ink' : 'text-ink'
                }`}
              >
                <Icon
                  className={`w-[18px] h-[18px] shrink-0 ${selected ? 'text-brand-primary' : 'text-ink-muted'}`}
                  aria-hidden="true"
                />
                <span className="flex-1 min-w-0 truncate text-sm font-medium">{item.label}</span>
                {item.parentLabel && <span className="text-xs text-ink-muted truncate">{item.parentLabel}</span>}
                {selected && <CornerDownLeft className="w-4 h-4 text-brand-primary shrink-0" aria-hidden="true" />}
              </li>
            );
          })}
        </ul>
        {results.length === 0 && (
          <p className="px-4 pb-6 pt-2 text-center text-sm text-ink-muted">{t('search.noResults')}</p>
        )}

        <div className="px-4 py-2 border-t border-border-subtle bg-surface-app text-[11px] text-ink-muted">
          {t('search.footerHint')}
        </div>
      </div>
    </div>
  );
};
