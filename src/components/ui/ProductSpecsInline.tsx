import React from 'react';
import { useProductFields } from '../../hooks/useProductFields';
import {
  getCompactProductSpecEntries,
  getProductSpecEntries,
  type ProductFieldKey,
  type ProductSpecsSource,
} from '../../config/industryProfiles';

export interface ProductSpecsInlineProps {
  item: ProductSpecsSource | null | undefined;
  className?: string;
  valueClassName?: string;
  separator?: string;
  /** Rendered when the product has no visible spec values. */
  fallback?: React.ReactNode;
  /** Slots to leave out (e.g. the primary slot when it already has its own column). */
  exclude?: ProductFieldKey[];
  /** Collapse consecutive numeric fields into one "الأبعاد: L×W×H" entry (for narrow cells). */
  compact?: boolean;
}

/**
 * Renders a product's spec values with the tenant's industry labels, e.g.
 * "الشاصية: X | الطول (م): 6" for trailers or "نوع الخشب: MDF | الطول: 2" for carpentry.
 */
export const ProductSpecsInline: React.FC<ProductSpecsInlineProps> = ({
  item,
  className,
  valueClassName = 'font-semibold text-slate-700',
  separator = ' | ',
  fallback = null,
  exclude,
  compact = true,
}) => {
  const { fields } = useProductFields();
  const visibleFields = exclude ? fields.filter((f) => !exclude.includes(f.key)) : fields;
  const entries = compact
    ? getCompactProductSpecEntries(item, visibleFields)
    : getProductSpecEntries(item, visibleFields).map((e) => ({ ...e, title: undefined as string | undefined }));
  if (entries.length === 0) return <>{fallback}</>;
  return (
    <span className={className}>
      {entries.map((e, idx) => (
        <React.Fragment key={e.key}>
          {idx > 0 && separator}
          <span title={e.title}>
            {e.label}:{' '}
            {/* Grouped dimensions are isolated LTR so "11×3×2.4" keeps its order inside RTL text. */}
            <span className={valueClassName} dir={e.title ? 'ltr' : undefined}>
              {e.value}
            </span>
          </span>
        </React.Fragment>
      ))}
    </span>
  );
};
