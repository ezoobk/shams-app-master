import React from 'react';

/**
 * Reference numbers mix Latin codes and Arabic names ("Ref-021-سالم-2026"). Each dash-separated
 * segment is isolated so the parts always read left to right in their stored order.
 */
export const RefText: React.FC<{ value: string; className?: string }> = ({ value, className = '' }) => (
  <span dir="ltr" className={`inline-block ${className}`}>
    {value.split('-').map((part, i) => (
      <React.Fragment key={i}>
        {i > 0 && '-'}
        <bdi>{part}</bdi>
      </React.Fragment>
    ))}
  </span>
);
