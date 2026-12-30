import { BADGE_TONE } from '../../../components/ui/uiClasses';
import React from 'react';
import { Activity, ChevronLeft, Clock, Coins, Factory } from 'lucide-react';
import { formatCurrency, numberToArabicWords } from '../../../utils/formatters';
import { Card, CardHeader } from '../../../components/ui/Card';
import { Badge } from '../../../components/ui/Badge';
import { Button } from '../../../components/ui/Button';
import { formatDashboardTimeAgo } from '../utils/dashboardMovements';
import { AmountInWords, DashboardMetricBox } from './DashboardMetricBox';
import type { WorkOrderMovement, WorkOrderSummaryMetrics } from '../types';

export interface DashboardWorkOrdersSectionProps {
  currentYear: number;
  metrics: WorkOrderSummaryMetrics;
  showCost: boolean;
  latestWOMovements: WorkOrderMovement[];
  onGoToWorkOrders: () => void;
  onMovementClick: (movement: WorkOrderMovement) => void;
}

export const DashboardWorkOrdersSection: React.FC<DashboardWorkOrdersSectionProps> = ({
  currentYear,
  metrics,
  showCost,
  latestWOMovements,
  onGoToWorkOrders,
  onMovementClick,
}) => {
  const { activeWorkOrdersCount, readyWorkOrdersCount, thisYearWorkOrders, thisYearWOTotalCost, thisYearWOItemsCount } =
    metrics;

  return (
    <Card as="section">
      <CardHeader
        icon={Activity}
        title={
          <span className="flex flex-wrap items-center gap-2">
            التصنيع والإنتاج
            <Badge tone="brand">{currentYear}</Badge>
          </span>
        }
        description={showCost ? 'تكلفة التصنيع لهذا العام وآخر الحركات على خط الإنتاج' : 'أوامر هذا العام وآخر الحركات على خط الإنتاج'}
        actions={
          <Button variant="secondary" size="sm" icon={Factory} iconEnd={ChevronLeft} onClick={onGoToWorkOrders}>
            سجل أوامر التصنيع
          </Button>
        }
      />

      <div className={`grid grid-cols-1 gap-3 ${showCost ? 'sm:grid-cols-3' : 'sm:grid-cols-2'}`}>
        {showCost && (
          <DashboardMetricBox
            label="إجمالي التكلفة هذا العام"
            value={formatCurrency(thisYearWOTotalCost)}
            unit="د.ل"
            icon={Coins}
            tone="brand"
            onClick={onGoToWorkOrders}
            title="عرض أوامر التصنيع"
          />
        )}
        <DashboardMetricBox
          label="أوامر التصنيع هذا العام"
          value={thisYearWorkOrders.length}
          unit={`أمر (${thisYearWOItemsCount} قطعة)`}
          icon={Factory}
          onClick={onGoToWorkOrders}
          title="عرض أوامر التصنيع"
        />
        <DashboardMetricBox
          label="قيد الإنتاج حالياً"
          value={activeWorkOrdersCount}
          unit={`نشط (${readyWorkOrdersCount} جاهز)`}
          icon={Clock}
          tone="warning"
          onClick={onGoToWorkOrders}
          title="عرض أوامر التصنيع النشطة"
        />
      </div>

      {showCost && thisYearWOTotalCost > 0 && (
        <AmountInWords label="إجمالي التكلفة بالحروف:" words={numberToArabicWords(thisYearWOTotalCost)} />
      )}

      <div className="mt-5 flex items-center justify-between gap-2">
        <h3 className="text-sm font-bold text-ink">آخر حركات أوامر التصنيع</h3>
        <span className="text-xs text-ink-muted">آخر 5 حركات</span>
      </div>

      {latestWOMovements.length > 0 ? (
        <ul className="mt-2 divide-y divide-border-subtle border border-border-subtle rounded-control overflow-hidden">
          {latestWOMovements.map((movement, idx) => {
            const IconComponent = movement.icon;
            return (
              <li key={`${movement.id}-${idx}`}>
                <button
                  type="button"
                  onClick={() => onMovementClick(movement)}
                  className="w-full flex items-center gap-3 px-3.5 py-3 text-start bg-surface-card hover:bg-surface-app transition-colors group focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-brand-primary"
                >
                  <span
                    className={`w-9 h-9 rounded-control flex items-center justify-center shrink-0 ${BADGE_TONE[movement.tone].badge}`}
                  >
                    <IconComponent className="w-4 h-4" aria-hidden="true" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="flex flex-wrap items-center gap-2 mb-0.5">
                      <Badge tone={movement.tone}>{movement.actionLabel}</Badge>
                      {movement.entityId && (
                        <span className="text-xs font-semibold text-ink tabular-nums" dir="ltr">
                          {movement.entityId}
                        </span>
                      )}
                      {movement.userName && <span className="text-xs text-ink-muted">بواسطة {movement.userName}</span>}
                    </span>
                    <span className="block text-sm font-medium text-ink truncate" title={movement.title}>
                      {movement.title}
                    </span>
                    {movement.details && (
                      <span className="block text-xs text-ink-muted truncate" title={movement.details}>
                        {movement.details}
                      </span>
                    )}
                  </span>
                  <span className="hidden sm:flex items-center gap-1 text-xs text-ink-muted shrink-0">
                    <Clock className="w-3.5 h-3.5" aria-hidden="true" />
                    {formatDashboardTimeAgo(movement.timestamp)}
                  </span>
                  <ChevronLeft
                    className="w-4 h-4 text-ink-muted group-hover:text-brand-primary shrink-0 rtl:rotate-0 ltr:rotate-180"
                    aria-hidden="true"
                  />
                </button>
              </li>
            );
          })}
        </ul>
      ) : (
        <div className="mt-2 py-8 text-center rounded-control border border-dashed border-border-strong bg-surface-app">
          <Factory className="w-8 h-8 mx-auto mb-2 text-ink-muted" aria-hidden="true" />
          <p className="text-sm text-ink-muted">لا توجد حركات مسجلة في أوامر التصنيع حتى الآن.</p>
        </div>
      )}
    </Card>
  );
};
