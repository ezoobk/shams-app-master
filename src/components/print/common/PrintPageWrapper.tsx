import React from 'react';

export interface PrintPageWrapperProps {
  id: string;
  title?: string;
  className?: string;
  children: React.ReactNode;
  isExcluded?: boolean;
}

export const PrintPageWrapper: React.FC<PrintPageWrapperProps> = ({
  id,
  className,
  children,
  isExcluded = false,
}) => {
  return (
    <div
      data-page-id={id}
      dir="rtl"
      className={`print-page relative p-8 sm:p-10 ${className || ''} ${isExcluded ? 'opacity-30 grayscale print:hidden' : ''}`}
      style={{ direction: 'rtl', textAlign: 'right' }}
    >
      <div className={isExcluded ? 'pointer-events-none' : ''}>
        {children}
      </div>
    </div>
  );
};
