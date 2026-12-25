import React from 'react';
import type { LucideIcon } from 'lucide-react';

export interface PageHeaderProps {
  title: string;
  subtitle?: string;
  icon?: LucideIcon;
  actions?: React.ReactNode;
  className?: string;
}

/**
 * Unified page header with optional icon, subtitle, and action slot.
 */
export const PageHeader: React.FC<PageHeaderProps> = ({
  title,
  subtitle,
  icon: Icon,
  actions,
  className = '',
}) => {
  return (
    <div data-guide="page-title" className={`flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${className}`}>
      <div className="min-w-0">
        <h1 className="text-xl sm:text-2xl font-bold text-ink flex items-center gap-2.5 break-words">
          {Icon && <Icon className="w-6 h-6 text-brand-primary shrink-0" aria-hidden="true" />}
          <span>{title}</span>
        </h1>
        {subtitle && <p className="text-sm text-ink-muted mt-1">{subtitle}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 w-full sm:w-auto sm:shrink-0">{actions}</div>}
    </div>
  );
};
