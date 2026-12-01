import React from 'react';

export interface PageContainerProps {
  children: React.ReactNode;
  maxWidth?: '4xl' | '5xl' | '6xl' | '7xl' | 'full';
  className?: string;
}

const MAX_WIDTH_MAP: Record<NonNullable<PageContainerProps['maxWidth']>, string> = {
  '4xl': 'max-w-4xl',
  '5xl': 'max-w-5xl',
  '6xl': 'max-w-6xl',
  '7xl': 'max-w-7xl',
  full: 'max-w-full',
};

/**
 * Unified outer container for application views.
 */
export const PageContainer: React.FC<PageContainerProps> = ({
  children,
  maxWidth = '7xl',
  className = '',
}) => {
  return (
    <div className={`w-full ${MAX_WIDTH_MAP[maxWidth]} mx-auto px-3 sm:px-6 pb-16 space-y-6 ${className}`}>
      {children}
    </div>
  );
};
