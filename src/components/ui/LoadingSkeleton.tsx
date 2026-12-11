import React from 'react';
import { useI18n } from '../../context/I18nContext';

export interface LoadingSkeletonProps {
  rows?: number;
  className?: string;
  label?: string;
}

/**
 * Unified loading skeleton for lazy-loaded routes and async data states.
 */
export const LoadingSkeleton: React.FC<LoadingSkeletonProps> = ({ rows = 5, className = '', label }) => {
  const { t } = useI18n();
  const ariaLabel = label ?? t('ui.loadingText');

  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={ariaLabel}
      className={`w-full space-y-4 animate-pulse ${className}`}
    >
      <div className="h-8 w-56 bg-surface-muted rounded-card" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="h-24 bg-surface-muted rounded-card" />
        <div className="h-24 bg-surface-muted rounded-card" />
        <div className="h-24 bg-surface-muted rounded-card" />
        <div className="h-24 bg-surface-muted rounded-card" />
      </div>
      <div className="bg-surface-card rounded-card border border-border-subtle p-4 space-y-3">
        {Array.from({ length: rows }).map((_, idx) => (
          <div key={idx} className="h-10 bg-surface-muted rounded-control" />
        ))}
      </div>
      <span className="sr-only">{ariaLabel}</span>
    </div>
  );
};
