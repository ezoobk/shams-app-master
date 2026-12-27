import { useState, useEffect, useLayoutEffect, useRef, type CSSProperties } from 'react';
import { Search, ChevronDown, Plus } from 'lucide-react';
import { useCustomers } from '../../context/CustomersContext';
import { findDuplicateParty } from '../../config/partyNames';

const MENU_GAP = 4;
/** Height of the search box above the list. */
const SEARCH_BOX_HEIGHT = 58;
const LIST_MAX_HEIGHT = 192;

/** `direction="up"` is for bars fixed to the bottom of the screen; its menu is not clipped by a scrolling bar. */
export const CustomerSelect = ({
  value,
  onChange,
  direction = 'down',
}: {
  value: string;
  onChange: (id: string) => void;
  direction?: 'up' | 'down';
}) => {
  const { customers, setCustomers } = useCustomers();
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const wrapperRef = useRef<HTMLDivElement>(null);
  const [upMenu, setUpMenu] = useState<{ style: CSSProperties; listHeight: number } | null>(null);

  // Fixed to the viewport instead of the wrapper, which a bar with its own scrolling would cut off.
  useLayoutEffect(() => {
    if (!isOpen || direction !== 'up') return;
    const place = () => {
      const rect = wrapperRef.current?.getBoundingClientRect();
      if (!rect) return;
      setUpMenu({
        style: {
          position: 'fixed',
          left: rect.left,
          width: rect.width,
          bottom: document.documentElement.clientHeight - rect.top + MENU_GAP,
        },
        listHeight: Math.max(96, Math.min(LIST_MAX_HEIGHT, rect.top - SEARCH_BOX_HEIGHT - 2 * MENU_GAP)),
      });
    };
    place();
    window.addEventListener('resize', place);
    window.addEventListener('scroll', place, true);
    return () => {
      window.removeEventListener('resize', place);
      window.removeEventListener('scroll', place, true);
    };
  }, [isOpen, direction]);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && isOpen) {
        e.stopPropagation();
        setIsOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [isOpen]);

  const selectedCustomer = customers.find(
    (c) => c.id === value || (value && c.name?.trim().toLowerCase() === value.trim().toLowerCase()),
  );
  // Walk-in sales go through quick sale; everything chosen here is for a named customer.
  const cashCustomer = customers.find((c) => c.isCash);
  const namesCash = Boolean(cashCustomer && findDuplicateParty(search, [cashCustomer]));
  const filteredCustomers = customers.filter(
    (c) => !c.isCash && (c.name.toLowerCase().includes(search.toLowerCase()) || (c.phone && c.phone.includes(search))),
  );

  const handleQuickCreate = () => {
    const newCustomer = { id: `C${Date.now()}`, name: search, phone: '', notes: '' };
    setCustomers([newCustomer, ...customers]);
    onChange(newCustomer.id);
    setIsOpen(false);
    setSearch('');
  };

  return (
    <div className="relative flex-1 min-w-[250px]" ref={wrapperRef}>
      <button
        type="button"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        className="w-full min-h-10 px-3 border border-border-strong rounded-control text-sm bg-surface-card cursor-pointer flex justify-between items-center gap-2 text-start focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
        onClick={() => setIsOpen(!isOpen)}
      >
        <span className={selectedCustomer || value ? 'text-ink font-medium truncate' : 'text-ink-muted truncate'}>
          {selectedCustomer ? selectedCustomer.name : value || '-- اختر الزبون أو اكتب لإضافة جديد --'}
        </span>
        <ChevronDown className="w-4 h-4 text-ink-muted shrink-0" aria-hidden="true" />
      </button>

      {isOpen && (
        <div
          className={`z-50 bg-surface-card border border-border-subtle rounded-control shadow-overlay overflow-hidden ${direction === 'up' ? 'fixed' : 'absolute left-0 right-0 top-full mt-1'}`}
          style={direction === 'up' ? upMenu?.style : undefined}
        >
          <div className="p-2 border-b border-border-subtle bg-surface-muted">
            <div className="relative">
              <Search className="w-4 h-4 text-ink-muted absolute right-2 top-2.5" aria-hidden="true" />
              <input
                type="text"
                autoFocus
                aria-label="ابحث عن عميل"
                placeholder="ابحث بالاسم أو اكتب اسماً جديداً..."
                className="w-full pe-2 ps-8 py-2 border border-border-strong rounded-control text-sm bg-surface-card text-ink outline-none focus:border-brand-primary"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
          </div>
          <div
            className="max-h-48 overflow-y-auto"
            style={direction === 'up' && upMenu ? { maxHeight: upMenu.listHeight } : undefined}
            role="listbox"
          >
            {filteredCustomers.length > 0 ? (
              filteredCustomers.map((c) => (
                <button
                  type="button"
                  role="option"
                  aria-selected={value === c.id}
                  key={c.id}
                  className={`block w-full text-start px-4 py-2 cursor-pointer hover:bg-surface-muted border-b border-border-subtle last:border-0 focus-visible:bg-surface-muted focus-visible:outline-none ${value === c.id ? 'bg-brand-soft text-brand-ink font-bold' : 'text-ink'}`}
                  onClick={() => {
                    onChange(c.id);
                    setIsOpen(false);
                    setSearch('');
                  }}
                >
                  <span className="block">{c.name}</span>
                  {c.phone && <bdi className="block text-xs text-ink-muted">{c.phone}</bdi>}
                </button>
              ))
            ) : namesCash ? (
              <p className="p-4 text-center text-sm text-ink-muted">«عميل نقدي» خاص بالبيع السريع. اختر عميلاً باسمه.</p>
            ) : search.trim() !== '' ? (
              <button
                type="button"
                className="w-full px-4 py-3 cursor-pointer hover:bg-success-soft text-success-ink flex items-center gap-2 font-semibold text-start focus-visible:bg-success-soft focus-visible:outline-none"
                onClick={handleQuickCreate}
              >
                <Plus className="w-4 h-4" aria-hidden="true" /> إضافة "{search}" كعميل جديد
              </button>
            ) : (
              <p className="p-4 text-center text-sm text-ink-muted">لا يوجد عملاء.</p>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
