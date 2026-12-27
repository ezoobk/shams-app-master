import React from 'react';
import { List, Grid, Database, Factory, Plus } from 'lucide-react';
import type { ResponsiveViewMode } from '../../../hooks/useResponsiveViewMode';
import { PageHeader } from '../../../components/ui/PageHeader';
import { Button } from '../../../components/ui/Button';

export interface WorkOrdersHeaderProps {
  viewMode: ResponsiveViewMode;
  onViewModeChange: (mode: ResponsiveViewMode) => void;
  onOpenLegacyImportModal: () => void;
  /** View mode and stock import apply to products only (hidden on open work orders). */
  showProductTools?: boolean;
  /** «أمر جديد»: shown when the user may create work orders. */
  onCreate?: () => void;
}

export const WorkOrdersHeader: React.FC<WorkOrdersHeaderProps> = ({
  viewMode,
  onViewModeChange,
  onOpenLegacyImportModal,
  showProductTools = true,
  onCreate,
}) => {
  return (
    <PageHeader
      icon={Factory}
      title={showProductTools ? 'أوامر التصنيع النشطة' : 'أوامر العمل المفتوحة'}
      subtitle={
        showProductTools
          ? 'تتبع المنتجات من التصنيع إلى البيع والنقل، وحدد منتجات لإصدار الفواتير أو أوامر النقل'
          : 'أعمال بلا تقدير: بنود تكلفة أثناء العمل، نسبة الزيادة والمكسب، العربون والدفعات، ثم فاتورة نهائية'
      }
      className="mb-5"
      actions={
        <>
          {showProductTools && (
            <>
            <div role="group" aria-label="طريقة العرض" className="flex items-center p-0.5 rounded-control bg-surface-muted">
              {(
                [
                  ['table', List, 'عرض كجدول'],
                  ['cards', Grid, 'عرض كبطاقات'],
                ] as const
              ).map(([mode, Icon, label]) => (
                <button
                  key={mode}
                  type="button"
                  aria-pressed={viewMode === mode}
                  aria-label={label}
                  title={label}
                  onClick={() => onViewModeChange(mode)}
                  className={`h-9 w-9 flex items-center justify-center rounded-[calc(var(--radius-control)-2px)] transition-colors ${
                    viewMode === mode ? 'bg-surface-card text-brand-primary shadow-card' : 'text-ink-muted hover:text-ink'
                  }`}
                >
                  <Icon className="w-4 h-4" aria-hidden="true" />
                </button>
              ))}
            </div>
            <Button variant="secondary" icon={Database} onClick={onOpenLegacyImportModal}>
              إدخال أرصدة سابقة (جرد)
            </Button>
            </>
          )}
          {onCreate && (
            <Button icon={Plus} data-guide="wo-new" onClick={onCreate}>
              أمر جديد
            </Button>
          )}
        </>
      }
    />
  );
};
