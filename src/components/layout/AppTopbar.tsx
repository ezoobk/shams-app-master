import React from 'react';
import { CircleHelp, Search } from 'lucide-react';
import { useI18n } from '../../context/I18nContext';
import { IconButton } from '../ui/Button';
import { roleLabelKey } from './navItems';

export interface AppTopbarProps {
  currentUser: { displayName: string; role?: string };
  serverOnline: boolean | null;
  onOpenSearch: () => void;
  onOpenHelp: () => void;
}

/** Desktop bar above every page: quick search, connection state and the signed-in user. */
export const AppTopbar: React.FC<AppTopbarProps> = ({ currentUser, serverOnline, onOpenSearch, onOpenHelp }) => {
  const { t } = useI18n();
  return (
    <header className="hidden md:flex sticky top-0 z-30 h-16 items-center gap-4 px-8 bg-surface-card/90 backdrop-blur border-b border-border-subtle">
      <button
        type="button"
        onClick={onOpenSearch}
        aria-keyshortcuts="Control+K"
        data-guide="search"
        className="flex-1 max-w-md h-10 flex items-center gap-2.5 px-3 rounded-control border border-border-subtle bg-surface-app text-sm text-ink-muted hover:border-border-strong transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand-primary"
      >
        <Search className="w-4 h-4" aria-hidden="true" />
        <span className="flex-1 text-start">{t('search.triggerLabel')}</span>
        <kbd className="font-sans text-[11px] border border-border-subtle bg-surface-card rounded-md px-1.5 py-0.5" dir="ltr">
          Ctrl K
        </kbd>
      </button>

      <div className="flex-1" />

      {serverOnline !== null && (
        <span className="inline-flex items-center gap-2 text-xs text-ink-muted">
          <span
            className={`w-2 h-2 rounded-full ${serverOnline ? 'bg-success-ink' : 'bg-danger-ink animate-pulse'}`}
            aria-hidden="true"
          />
          {serverOnline ? t('header.onlineBadge') : t('header.offlineShort')}
        </span>
      )}

      <IconButton icon={CircleHelp} label="المساعدة" aria-haspopup="dialog" data-guide="help" onClick={onOpenHelp} />

      <div data-guide="account" className="flex items-center gap-2.5 ps-4 border-s border-border-subtle">
        <span className="w-9 h-9 rounded-full bg-brand-soft text-brand-primary flex items-center justify-center font-bold text-sm">
          {currentUser.displayName ? currentUser.displayName.charAt(0) : 'U'}
        </span>
        <span className="flex flex-col leading-tight">
          <span className="text-sm font-semibold text-ink">{currentUser.displayName}</span>
          <span className="text-[11px] text-ink-muted">{t(roleLabelKey(currentUser.role))}</span>
        </span>
      </div>
    </header>
  );
};
