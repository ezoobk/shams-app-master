import React from 'react';
import type { AppSettings } from '../../types/index';
import {
  formatProductSpecs,
  getProductSpecEntries,
  resolveProductFields,
  type ProductSpecsSource,
} from '../../config/industryProfiles';

export interface PrintProductSpecsProps {
  item: ProductSpecsSource | null | undefined;
  appSettings: AppSettings | null | undefined;
  /** `blocks` renders one <div> per spec (grid layouts); `inline` renders a single " | " line. */
  variant?: 'blocks' | 'inline';
  className?: string;
  valueClassName?: string;
}

/**
 * Product specs for printed documents, labelled by the tenant's industry profile and limited to
 * the fields the tenant marked "show in print". Renders nothing when there is nothing to show.
 */
export const PrintProductSpecs: React.FC<PrintProductSpecsProps> = ({
  item,
  appSettings,
  variant = 'blocks',
  className,
  valueClassName = 'font-bold',
}) => {
  const fields = resolveProductFields(appSettings);
  if (variant === 'inline') {
    const text = formatProductSpecs(item, fields, { forPrint: true });
    return text ? <div className={className}>{text}</div> : null;
  }
  const entries = getProductSpecEntries(item, fields, { forPrint: true });
  return (
    <>
      {entries.map((e) => (
        <div key={e.key} className={className}>
          {e.label}: <span className={valueClassName}>{e.value}</span>
        </div>
      ))}
    </>
  );
};
