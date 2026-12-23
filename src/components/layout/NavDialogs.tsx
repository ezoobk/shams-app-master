import React, { useEffect, useState } from 'react';
import { Lock, RotateCcw } from 'lucide-react';
import { Modal } from '../ui/Modal';
import { Button } from '../ui/Button';
import { FEATURE_LABELS_AR, isFeatureKey } from '../../config/featureMap';
import { ALWAYS_SHOWN_TABS } from '../../config/navPreferences';
import type { LockedNavItem, NavGroup } from './navItems';

export interface UpgradeDialogProps {
  item: LockedNavItem | null;
  planNameAr?: string | null;
  onClose: () => void;
  onRequestUpgrade: () => void;
}

/** Shown to the company admin on a plan-locked page: what it is, and the way to upgrade. */
export const UpgradeDialog: React.FC<UpgradeDialogProps> = ({ item, planNameAr, onClose, onRequestUpgrade }) => {
  const label = item ? (isFeatureKey(item.feature) ? FEATURE_LABELS_AR[item.feature] : item.feature) : '';
  return (
    <Modal
      isOpen={!!item}
      onClose={onClose}
      size="sm"
      title={
        <span className="inline-flex items-center gap-2">
          <Lock className="w-4 h-4 text-warning-ink" aria-hidden="true" />
          {item?.label}
        </span>
      }
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            إغلاق
          </Button>
          <Button onClick={onRequestUpgrade}>طلب ترقية</Button>
        </>
      }
    >
      <div className="space-y-2 text-sm text-ink">
        <p>
          وحدة «{label}» غير مشمولة في باقتك الحالية
          {planNameAr ? (
            <>
              {' '}
              «<span className="font-semibold">{planNameAr}</span>»
            </>
          ) : null}
          .
        </p>
        <p className="text-ink-muted">
          من صفحة الاشتراك تختار الباقة التي تشملها وترسل طلب الترقية، وتُفتح الوحدة لكل مستخدمي شركتك بعد اعتماده.
        </p>
      </div>
    </Modal>
  );
};

export interface CustomizeMenuDialogProps {
  isOpen: boolean;
  groups: NavGroup[];
  hidden: readonly string[];
  onClose: () => void;
  onSave: (hidden: string[]) => void;
}

/** Lets each user hide the menu pages they do not use. Hidden pages still open from search. */
export const CustomizeMenuDialog: React.FC<CustomizeMenuDialogProps> = ({ isOpen, groups, hidden, onClose, onSave }) => {
  const [draft, setDraft] = useState<Set<string>>(() => new Set(hidden));

  useEffect(() => {
    if (isOpen) setDraft(new Set(hidden));
  }, [isOpen, hidden]);

  const toggle = (id: string, shown: boolean) =>
    setDraft((prev) => {
      const next = new Set(prev);
      if (shown) next.delete(id);
      else next.add(id);
      return next;
    });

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
          <Button variant="ghost" icon={RotateCcw} onClick={() => setDraft(new Set())} className="me-auto">
            استعادة الافتراضي
          </Button>
          <Button variant="ghost" onClick={onClose}>
            إلغاء
          </Button>
          <Button onClick={() => onSave([...draft].filter((id) => availableIds.has(id)))}>حفظ</Button>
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
      </div>
    </Modal>
  );
};
