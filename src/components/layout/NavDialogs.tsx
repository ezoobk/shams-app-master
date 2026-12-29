import React, { useEffect, useState } from 'react';
import { Lock, RotateCcw } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { ALWAYS_SHOWN_TABS, type NavPreferences } from '../../config/navPreferences';
import type { NavGroup } from './navItems';

export interface CustomizeMenuDialogProps {
  isOpen: boolean;
  groups: NavGroup[];
  /** Pages the plan lacks (company admin only); 0 leaves their checkbox out. */
  lockedCount: number;
  hidden: readonly string[];
  hideLocked: boolean;
  onClose: () => void;
  onSave: (prefs: NavPreferences) => void;
}

/** Lets each user hide the menu pages they do not use. Hidden pages still open from search. */
export const CustomizeMenuDialog: React.FC<CustomizeMenuDialogProps> = ({
  isOpen,
  groups,
  lockedCount,
  hidden,
  hideLocked,
  onClose,
  onSave,
}) => {
  const [draft, setDraft] = useState<Set<string>>(() => new Set(hidden));
  const [showLocked, setShowLocked] = useState(!hideLocked);

  useEffect(() => {
    if (!isOpen) return;
    setDraft(new Set(hidden));
    setShowLocked(!hideLocked);
  }, [isOpen, hidden, hideLocked]);

  const toggle = (id: string, shown: boolean) =>
    setDraft((prev) => {
      const next = new Set(prev);
      if (shown) next.delete(id);
      else next.add(id);
      return next;
    });

  const restoreDefault = () => {
    setDraft(new Set());
    setShowLocked(true);
  };

  // Only ids the user can see now are saved; choices for pages they lost access to are dropped.
  const availableIds = new Set(groups.flatMap((g) => g.items.map((i) => i.id)));

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      size="sm"
      title="تخصيص القائمة"
      description="اختر الأقسام التي تظهر لك في القائمة الجانبية. الأقسام المخفية تبقى متاحة من البحث، وهذا الاختيار لك وحدك."
      footer={
        <>
          <Button variant="ghost" icon={RotateCcw} onClick={restoreDefault} className="me-auto">
            استعادة الافتراضي
          </Button>
          <Button variant="ghost" onClick={onClose}>
            إلغاء
          </Button>
          <Button onClick={() => onSave({ hidden: [...draft].filter((id) => availableIds.has(id)), hideLocked: !showLocked })}>حفظ</Button>
        </>
      }
    >
      <div className="space-y-4">
        {groups.map((group) => (
          <fieldset key={group.id} className="space-y-1">
            {group.label && <legend className="text-xs font-semibold text-ink-muted pb-1">{group.label}</legend>}
            {group.items.map((item) => {
              const fixed = ALWAYS_SHOWN_TABS.includes(item.id);
              const Icon = item.icon;
              return (
                <label
                  key={item.id}
                  className={`flex items-center gap-3 h-9 px-2 rounded-control text-sm text-ink select-none ${
                    fixed ? 'opacity-60' : 'cursor-pointer hover:bg-surface-muted'
                  }`}
                >
                  <input
                    type="checkbox"
                    className="w-4 h-4 accent-brand-primary"
                    checked={fixed || !draft.has(item.id)}
                    disabled={fixed}
                    onChange={(e) => toggle(item.id, e.target.checked)}
                  />
                  <Icon className="w-4 h-4 text-ink-muted shrink-0" aria-hidden="true" />
                  <span className="flex-1 truncate">{item.label}</span>
                  {fixed && <span className="text-[11px] text-ink-muted">دائماً</span>}
                </label>
              );
            })}
          </fieldset>
        ))}
        {lockedCount > 0 && (
          <fieldset className="space-y-1 pt-3 border-t border-border-subtle">
            <legend className="sr-only">خارج باقتك</legend>
            <label className="flex items-center gap-3 min-h-9 px-2 rounded-control text-sm text-ink select-none cursor-pointer hover:bg-surface-muted">
              <input
                type="checkbox"
                className="w-4 h-4 accent-brand-primary"
                checked={showLocked}
                onChange={(e) => setShowLocked(e.target.checked)}
              />
              <Lock className="w-4 h-4 text-ink-muted shrink-0" aria-hidden="true" />
              <span className="flex-1">متاح في باقات أخرى</span>
              <span className="text-[11px] text-ink-muted tabular-nums">{lockedCount}</span>
            </label>
          </fieldset>
        )}
      </div>
    </Modal>
  );
};
