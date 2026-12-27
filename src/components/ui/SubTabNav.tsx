import React from 'react';
import type { LucideIcon } from 'lucide-react';

export interface SubTabItem {
  id: string;
  label: string;
  icon: LucideIcon;
  count?: number;
}

interface SubTabNavProps {
  tabs: SubTabItem[];
  activeTab: string;
  onChange: (tabId: string) => void;
  title?: string;
  description?: string;
  /** Accessible name for the tab list. */
  ariaLabel?: string;
  className?: string;
}

export const SubTabNav: React.FC<SubTabNavProps> = ({
  tabs,
  activeTab,
  onChange,
  title,
  description,
  ariaLabel,
  className = '',
}) => {
  // If only 1 tab is available (e.g. restricted by permissions), don't render switcher bar
  if (tabs.length <= 1) return null;

  return (
    <div className={`mb-6 flex items-center justify-between flex-wrap gap-3 ${className}`}>
      <div className="w-full md:w-auto overflow-x-auto max-w-full">
        <div
          role="tablist"
          data-guide="sub-tabs"
          aria-label={ariaLabel ?? title}
          className="inline-flex min-w-max items-center gap-1 p-1 rounded-control bg-surface-muted border border-border-subtle"
        >
          {tabs.map((tab) => {
            const isActive = activeTab === tab.id;
            const Icon = tab.icon;
            return (
              <button
                key={tab.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => onChange(tab.id)}
                className={`flex items-center gap-2 px-3 sm:px-4 h-9 rounded-[calc(var(--radius-control)-2px)] text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 transition-colors ${
                  isActive ? 'bg-surface-card text-ink shadow-card' : 'text-ink-muted hover:text-ink'
                }`}
              >
                <Icon className={`w-4 h-4 shrink-0 ${isActive ? 'text-brand-primary' : ''}`} aria-hidden="true" />
                <span>{tab.label}</span>
                {typeof tab.count === 'number' && (
                  <span
                    className={`text-xs px-2 py-0.5 rounded-full tabular-nums font-semibold ${
                      isActive ? 'bg-brand-soft text-brand-ink' : 'bg-surface-card text-ink-muted'
                    }`}
                  >
                    {tab.count}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>
      {(title || description) && (
        <div className="text-end hidden md:block px-2">
          {title && <div className="text-xs font-semibold text-ink">{title}</div>}
          {description && <div className="text-[11px] text-ink-muted">{description}</div>}
        </div>
      )}
    </div>
  );
};
