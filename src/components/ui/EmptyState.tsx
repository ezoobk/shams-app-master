import React from 'react';
import { Inbox, type LucideIcon } from 'lucide-react';
import { useI18n } from '../../context/I18nContext';

export interface EmptyStateProps {
  title?: string;
  description?: string;
  icon?: LucideIcon;
  action?: React.ReactNode;
  className?: string;
}

/**
 * Unified empty state placeholder for tables, lists, and views.
 */
export const EmptyState: React.FC<EmptyStateProps> = ({
  title,
  description,
  icon: Icon = Inbox,
  action,
  className = '',
}) => {
  const { t } = useI18n();
  const displayTitle = title ?? t('ui.emptyTitle');

  return (
    <div
      className={`flex flex-col items-center justify-center text-center py-12 px-4 rounded-card border border-dashed border-border-strong bg-surface-card/70 ${className}`}
    >
      <div className="w-12 h-12 rounded-full bg-brand-soft text-brand-primary flex items-center justify-center mb-3">
        <Icon className="w-6 h-6" aria-hidden="true" />
      </div>
      <h3 className="text-sm font-bold text-ink">{displayTitle}</h3>
      {description && <p className="text-xs text-ink-muted mt-1 max-w-md">{description}</p>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
};
