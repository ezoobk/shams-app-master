import React from 'react';
import { ArrowDown, ArrowUp, Copy, Edit, Paperclip, Printer, ShoppingCart, Trash2 } from 'lucide-react';
import type { Estimate, EstimateCategory } from '../../../types';
import { formatCurrency, parseDateSafely } from '../../../utils/formatters';
import { getEstimateDate } from '../utils/estimatesViewHelpers';
import { useProductFields } from '../../../hooks/useProductFields';
import { ProductSpecsInline } from '../../../components/ui/ProductSpecsInline';
import { getPrimaryFieldLabel } from '../../../config/industryProfiles';
import { IconButton } from '../../../components/ui/Button';
import { Badge } from '../../../components/ui/Badge';

interface EstimatesTableProps {
  estimates: Estimate[];
  estimateCategories: EstimateCategory[];
  sortBy: string;
  onChangeSort: (nextSort: string) => void;
  canPrint: boolean;
  canEdit: boolean;
  canDelete: boolean;
  onAddToCart: (est: Estimate) => void;
  onPrint: (est: Estimate) => void;
  onEdit: (est: Estimate) => void;
  /** Shown when the user may create estimates: a new estimate copied from this one. */
  onCopy?: (est: Estimate) => void;
  onDelete: (est: Estimate) => void;
  onOpenAttachments: (est: Estimate) => void;
  onEditDenied: () => void;
}

/** Sortable desktop table view for estimates with inline quick actions. */
export const EstimatesTable: React.FC<EstimatesTableProps> = ({
  estimates,
  estimateCategories,
  sortBy,
  onChangeSort,
  canPrint,
  canEdit,
  canDelete,
  onAddToCart,
  onPrint,
  onEdit,
  onCopy,
  onDelete,
  onOpenAttachments,
  onEditDenied,
}) => {
  const { fields } = useProductFields();
  const primaryLabel = getPrimaryFieldLabel(fields);
  const sortHeader = (label: string, active: 'desc' | 'asc' | null, onClick: () => void, title: string) => (
    <th scope="col" className="px-4 py-3 font-semibold text-center" aria-sort={active === 'desc' ? 'descending' : active === 'asc' ? 'ascending' : undefined}>
      <button
        type="button"
        onClick={onClick}
        title={title}
        className="inline-flex items-center gap-1 rounded-sm hover:text-ink transition-colors focus-visible:outline-2 focus-visible:outline-brand-primary"
      >
        {label}
        {active === 'desc' && <ArrowDown className="w-3.5 h-3.5 text-brand-primary" aria-hidden="true" />}
        {active === 'asc' && <ArrowUp className="w-3.5 h-3.5 text-brand-primary" aria-hidden="true" />}
      </button>
    </th>
  );
  const stop = (fn: () => void) => (e: React.MouseEvent) => {
    e.stopPropagation();
    fn();
  };

  return (
    <div className="bg-surface-card border border-border-subtle rounded-card overflow-hidden shadow-card mb-4">
      <div className="overflow-x-auto">
        <table className="w-full text-start text-sm">
          <thead className="bg-surface-muted text-ink-muted text-xs border-b border-border-subtle">
            <tr>
              <th scope="col" className="px-4 py-3 font-semibold text-start">المنتج / الوصف</th>
              <th scope="col" className="px-4 py-3 font-semibold text-start">التصنيف</th>
              {primaryLabel && <th scope="col" className="px-4 py-3 font-semibold text-start">{primaryLabel}</th>}
              {sortHeader(
                'التاريخ',
                sortBy === 'date' ? 'desc' : sortBy === 'date_asc' ? 'asc' : null,
                () => onChangeSort(sortBy === 'date' ? 'date_asc' : 'date'),
                'ترتيب حسب التاريخ'
              )}
              <th scope="col" className="px-4 py-3 font-semibold text-center">المواصفات</th>
              <th scope="col" className="px-4 py-3 font-semibold text-center">المرفقات</th>
              <th scope="col" className="px-4 py-3 font-semibold text-center">التكلفة</th>
              <th scope="col" className="px-4 py-3 font-semibold text-center">الربح</th>
              {sortHeader(
                'سعر البيع',
                sortBy === 'price' ? 'desc' : sortBy === 'price_asc' ? 'asc' : null,
                () => onChangeSort(sortBy === 'price' ? 'price_asc' : 'price'),
                'ترتيب حسب سعر البيع'
              )}
              <th scope="col" className="px-4 py-3 font-semibold text-center w-32">الإجراءات</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-border-subtle">
            {estimates.map((est) => (
              <tr
                key={est.id}
                onDoubleClick={() => {
                  if (!canEdit) {
                    onEditDenied();
                    return;
                  }
                  onEdit(est);
                }}
                className="hover:bg-surface-muted/60 transition-colors cursor-pointer"
              >
                <td className="px-4 py-3">
                  <div className="font-semibold text-ink whitespace-pre-line">{est.desc}</div>
                  {est.notes && (
                    <div className="text-xs text-ink-muted mt-1 max-w-[200px] truncate" title={est.notes}>
                      {est.notes}
                    </div>
                  )}
                </td>
                <td className="px-4 py-3">
                  <Badge tone="neutral" className="whitespace-nowrap">
                    {estimateCategories.find((c) => c.id === est.categoryId)?.name || 'غير مصنف'}
                  </Badge>
                </td>
                {primaryLabel && <td className="px-4 py-3 font-semibold text-ink">{est.chassis}</td>}
                <td className="px-4 py-3 text-center text-xs whitespace-nowrap tabular-nums">
                  <div className="font-semibold text-ink">
                    {getEstimateDate(est).toLocaleDateString('ar-LY', { year: 'numeric', month: 'numeric', day: 'numeric' })}
                  </div>
                  {est.lastUpdated && est.date && est.lastUpdated !== est.date && (
                    <div className="text-[11px] text-ink-muted mt-0.5">
                      تحديث: {parseDateSafely(est.lastUpdated).toLocaleDateString('ar-LY')}
                    </div>
                  )}
                </td>
                <td className="px-4 py-3 text-center text-xs text-ink-muted tabular-nums">
                  <ProductSpecsInline item={est} exclude={['chassis']} separator=" • " fallback="—" />
                </td>
                <td className="px-4 py-3 text-center">
                  {est.attachments && est.attachments.length > 0 ? (
                    <button
                      type="button"
                      onClick={stop(() => onOpenAttachments(est))}
                      className="inline-flex items-center gap-1 text-info-ink bg-info-soft px-2 py-0.5 rounded-full hover:brightness-95 transition"
                      title="عرض المرفقات"
                    >
                      <Paperclip className="w-3.5 h-3.5" aria-hidden="true" />
                      <span className="font-semibold text-xs tabular-nums">{est.attachments.length}</span>
                    </button>
                  ) : (
                    <span className="text-ink-muted/50">—</span>
                  )}
                </td>
                <td className="px-4 py-3 text-center text-ink-muted tabular-nums" dir="ltr">
                  {formatCurrency(est.totalCost)}
                </td>
                <td className="px-4 py-3 text-center font-semibold text-success-ink tabular-nums" dir="ltr">
                  {formatCurrency(est.sellPrice - est.totalCost)}
                </td>
                <td className="px-4 py-3 text-center font-bold text-ink tabular-nums" dir="ltr">
                  {formatCurrency(est.sellPrice)}
                </td>
                <td className="px-4 py-3">
                  <div className="flex justify-center gap-0.5" onDoubleClick={(e) => e.stopPropagation()}>
                    <IconButton
                      icon={ShoppingCart}
                      label="إضافة للسلة"
                      variant="soft"
                      size="sm"
                      onClick={stop(() => onAddToCart(est))}
                    />
                    {canPrint && <IconButton icon={Printer} label="طباعة وعرض سريع" size="sm" onClick={stop(() => onPrint(est))} />}
                    {canEdit && <IconButton icon={Edit} label="تعديل" size="sm" onClick={() => onEdit(est)} />}
                {onCopy && <IconButton icon={Copy} label="نسخ إلى تقدير جديد" size="sm" onClick={stop(() => onCopy(est))} />}
                    {canDelete && (
                      <IconButton
                        icon={Trash2}
                        label="حذف"
                        size="sm"
                        className="text-danger-ink hover:bg-danger-soft hover:text-danger-ink"
                        onClick={() => onDelete(est)}
                      />
                    )}
                  </div>
                </td>
              </tr>
            ))}
            {estimates.length === 0 && (
              <tr>
                <td colSpan={10} className="p-10 text-center text-ink-muted">
                  لا توجد تقديرات متاحة.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
};
