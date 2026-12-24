import React from 'react';
import { Building2, Edit, FileText, MapPin, Phone, ShoppingBag, Trash2 } from 'lucide-react';
import type { Supplier } from '../../../types';
import { formatCurrency } from '../../../utils/formatters';
import { Card } from '../../../components/ui/Card';
import { Button, IconButton } from '../../../components/ui/Button';
import { EmptyState } from '../../../components/ui/EmptyState';

interface SupplierCardsGridProps {
  suppliers: Supplier[];
  /** True when search or filters are active (changes the empty-state message). */
  isFiltered: boolean;
  getInvoicesCount: (supplier: Supplier) => number;
  canEdit: boolean;
  canDelete: boolean;
  onEdit: (supplier: Supplier) => void;
  onDelete: (supplier: Supplier) => void;
  onViewInvoices: (supplier: Supplier) => void;
  /** Opens the account statement; omitted when the user lacks `payments:view`. */
  onViewStatement?: (supplier: Supplier) => void;
  /** Current balance (what we owe the supplier); omitted when the user lacks `payments:view`. */
  getBalance?: (supplier: Supplier) => number;
}

const balanceTone = (b: number) => (b > 0.0005 ? 'text-danger-ink' : b < -0.0005 ? 'text-success-ink' : 'text-ink-muted');

/** Responsive card grid of supplier profiles with balance, purchase invoice count and actions. */
export const SupplierCardsGrid: React.FC<SupplierCardsGridProps> = ({
  suppliers,
  isFiltered,
  getInvoicesCount,
  canEdit,
  canDelete,
  onEdit,
  onDelete,
  onViewInvoices,
  onViewStatement,
  getBalance,
}) => {
  if (suppliers.length === 0) {
    return <EmptyState icon={Building2} title={isFiltered ? 'لا توجد نتائج تطابق بحثك' : 'لا يوجد موردون مضافون حالياً.'} />;
  }
  return (
    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
      {suppliers.map((s, idx) => {
        const invCount = getInvoicesCount(s);
        const balance = getBalance?.(s);
        return (
          <Card as="article" key={s.id} className="flex flex-col justify-between gap-3">
            <div className="space-y-3">
              <div className="flex items-start justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0 flex-1">
                  <div className="w-10 h-10 rounded-control bg-brand-soft text-brand-primary flex items-center justify-center shrink-0">
                    <Building2 className="w-5 h-5" aria-hidden="true" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <h3 className="font-bold text-ink text-base break-words">{s.name}</h3>
                    <span className="text-xs text-ink-muted font-mono tabular-nums">#{idx + 1}</span>
                  </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {canEdit && <IconButton icon={Edit} size="sm" label={`تعديل ${s.name}`} onClick={() => onEdit(s)} />}
                  {canDelete && (
                    <IconButton
                      icon={Trash2}
                      size="sm"
                      label={`حذف ${s.name}`}
                      onClick={() => onDelete(s)}
                      className="text-danger-ink hover:bg-danger-soft hover:text-danger-ink"
                    />
                  )}
                </div>
              </div>

              {(s.phone || s.address || s.notes) && (
                <div className="space-y-2 text-sm text-ink-muted">
                  {s.phone && (
                    <div className="flex items-center gap-2">
                      <Phone className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span className="font-mono tabular-nums" dir="ltr">{s.phone}</span>
                    </div>
                  )}
                  {s.address && (
                    <div className="flex items-center gap-2 min-w-0">
                      <MapPin className="w-4 h-4 shrink-0" aria-hidden="true" />
                      <span className="truncate">{s.address}</span>
                    </div>
                  )}
                  {s.notes && <p className="bg-surface-muted px-3 py-2 rounded-control text-xs line-clamp-3 whitespace-pre-line">{s.notes}</p>}
                </div>
              )}

              {balance !== undefined && (
                <div className="flex items-center justify-between bg-surface-muted rounded-control px-3 py-2 text-sm">
                  <span className="font-bold text-ink-muted">الرصيد المستحق</span>
                  <span className={`font-bold tabular-nums ${balanceTone(balance)}`} dir="ltr">
                    {formatCurrency(balance)}
                  </span>
                </div>
              )}
            </div>

            <div className="flex items-center gap-2 pt-3 border-t border-border-subtle">
              <Button
                variant="secondary"
                size="sm"
                icon={ShoppingBag}
                onClick={() => onViewInvoices(s)}
                className="flex-1 min-w-0"
                aria-label={`عرض فواتير ${s.name} (${invCount})`}
              >
                <span>الفواتير</span>
                <span
                  className={`text-[11px] font-bold tabular-nums px-1.5 rounded-full ${
                    invCount > 0 ? 'bg-brand-primary text-white' : 'bg-surface-muted text-ink-muted'
                  }`}
                >
                  {invCount}
                </span>
              </Button>
              {onViewStatement && (
                <Button variant="soft" size="sm" icon={FileText} onClick={() => onViewStatement(s)} className="flex-1 min-w-0">
                  كشف حساب
                </Button>
              )}
            </div>
          </Card>
        );
      })}
    </div>
  );
};
